"""Local shopping acceptance: ephemeral PostgreSQL + isolated app processes, no live provider."""
import argparse
import concurrent.futures
import json
import os
from pathlib import Path
import secrets
import shutil
import tempfile
import signal
import socket
import subprocess as sp
import time

CASES = {
    'l10n_journey': (35058, 'l10n-journey'),
    'upgrade': (35042, 'market-upgrade'),
    'address': (35004, 'shipping'), 'cart': (35005, 'cart-sync'),
    'locale': (35006, 'storefront-localization'), 'reserve': (35007, 'reservations'),
    'home': (35008, 'storefront-home'), 'support': (35009, 'store-service'),
    'settings': (35010, 'settings'), 'guest': (35012, 'guest-cart'),
    'variant': (35013, 'variant-selection'), 'catalog': (35014, 'catalog'),
    'reviews': (35015, 'reviews'), 'indexing': (35016, 'indexing'),
    'history': (35019, 'history'), 'refund': (35021, 'refund'),
    'recovery': (35022, 'recovery'), 'cancellation': (35023, 'cancellation'),
    'fulfillment': (35024, 'fulfillment'), 'analytics': (35025, 'analytics'),
    'conversion': (35033, 'market-conversion'),
    'ledger': (35032, 'market-ledger'),
    'returns': (35031, 'order-returns'),
    'landed': (35030, 'landed-cost'),
    'lanes': (35029, 'shipping-lanes'),
    'mail': (35028, 'campaign-mail'),
    'audiences': (35027, 'audiences'),
    'promotions': (35026, 'market-promotions'),
    'legacy': (35056, 'legacy-catalog'),
    'visibility': (35055, 'published-products'),
    'backfill': (35057, 'translation-backfill'),
}
# Every segment has its own two-market sample plus the responsible feature's
# existing recovery/denial cases. The complete batch runs each case only once.
SEGMENTS = {
    'market_locale': 'locale settings catalog variant support',
    'market_price': 'address catalog cart guest variant market_journey',
    'market_admin': 'analytics catalog home settings reserve refund',
    'market_translation': 'catalog home support',
    'market_growth': 'catalog indexing promotions audiences mail',
    'market_fulfillment': 'lanes landed fulfillment returns ledger conversion',
    'market_currency': 'cart variant',
    'market_journey': '',
}
for port, segment in enumerate(SEGMENTS, 35034):
    CASES[segment] = (port, 'market-operations')
JEST = 'address cart currency reserve quote catalog reviews attempt history transition refund recovery cancellation fulfillment analytics funnel'.split()
ROOT = Path(__file__).resolve().parents[2]
IMAGE = 'postgres:18.1-alpine3.23'
LOCAL = '127.0.0.1'


def docker(*args, **kwargs):
    return sp.check_output(['docker', *args], text=True, **kwargs).strip()


def check_schema(container, env):
    # Prisma ignores partial indexes. Check the invariant independently of the model diff.
    index = docker('exec', container, 'psql', '-XAt', '-U', 'postgres', '-d', 'shopping_template', '-c',
                   "SELECT indexdef FROM pg_indexes WHERE schemaname='public' AND tablename='cart_items' "
                   "AND indexname='cart_items_no_variant_key'")
    if 'UNIQUE INDEX' not in index or '("userId", "productId") WHERE ("variantId" IS NULL)' not in index:
        raise RuntimeError('Missing unique cart index for items without variants')
    schema = 'prisma/schema.prisma'
    diff = sp.check_output(['pnpm', 'exec', 'prisma', 'migrate', 'diff', '--from-schema-datasource', schema,
                            '--to-schema-datamodel', schema, '--script'], env=env, text=True)
    # Compare only. Never execute cleanup SQL for retired objects retained by main.
    retained = {
        'ALTER TABLE "products" DROP CONSTRAINT "products_brandId_fkey";',
        'ALTER TABLE "products" DROP COLUMN "brandId";',
        'DROP TABLE "brands";', 'DROP TABLE "notification_templates";', 'DROP TYPE "UserTargetType";',
    }
    changes = {line for line in diff.splitlines() if line and not line.startswith('--')}
    if changes != retained:
        raise RuntimeError(f'Unexpected migration drift: {changes ^ retained}')
    print('PASS migration history, retained legacy objects and cart index', flush=True)


def check_upgrade(container, base, env, create):
    # Start at main's last migration. Never use a schema push or a shared database.
    old = '20261229001100_shopping_events'
    target, restored = 'yoyo_upgrade_test', 'yoyo_restored_test'
    create(target)
    local = dict(env, DATABASE_URL=base + target, YOYO_UPGRADE_TEST='1')
    migrations = Path('prisma/migrations')
    history = sorted(p.parent.name for p in migrations.glob('*/migration.sql'))
    baseline = history[:history.index(old) + 1]
    def sql(query, name=target):
        return docker('exec', '-i', container, 'psql', '-XqAt', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1',
                      '-d', name, input=query)

    def snapshot(name, versions):
        rows = sql('SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL ORDER BY 1', name)
        if rows.splitlines() != versions:
            raise RuntimeError('Unexpected upgrade migration history')
        index = sql("SELECT indexdef FROM pg_indexes WHERE indexname='cart_items_no_variant_key'", name)
        if 'UNIQUE INDEX' not in index or 'WHERE ("variantId" IS NULL)' not in index:
            raise RuntimeError('Lost null-variant cart uniqueness')
        actual = sql('''SELECT p.name,p.slug,p.price,i.quantity,i."reservedQuantity",c.quantity,
                         o.currency,o."totalAmount",t.currency,t."receivedMinor"
                         FROM products p JOIN inventory i ON p.id=i."productId"
                         JOIN cart_items c ON c."productId"=p.id JOIN orders o ON o."userId"=c."userId"
                         JOIN payments t ON t."orderId"=o.id''', name)
        if actual != '旧书架|legacy-shelf|12.00|7|3|1|USD|12.00|USD|1200':
            raise RuntimeError('Legacy commerce mismatch: ' + actual)
        print('PASS snapshot', name, versions[-1], actual, flush=True)

    with tempfile.TemporaryDirectory() as directory:
        temp = Path(directory)
        shutil.copyfile('prisma/schema.prisma', temp / 'schema.prisma')
        (temp / 'migrations').mkdir()
        shutil.copyfile(migrations / 'migration_lock.toml', temp / 'migrations/migration_lock.toml')
        for entry in baseline:
            shutil.copytree(migrations / entry, temp / 'migrations' / entry)
        sp.run(['pnpm', 'exec', 'prisma', 'migrate', 'deploy', '--schema', str(temp / 'schema.prisma')],
               env=local, check=True, stdout=sp.DEVNULL)
    sql('''INSERT INTO users(id,email,"updatedAt") VALUES ('buyer','buyer@example.invalid',now());
           INSERT INTO categories(id,name,slug,"updatedAt") VALUES ('cat','家具','furniture',now());
           INSERT INTO products(id,name,slug,sku,price,"categoryId","updatedAt",status)
           VALUES ('old-shelf','旧书架','legacy-shelf','BOOK',12,'cat',now(),'PUBLISHED');
           INSERT INTO inventory(id,"productId",quantity,"reservedQuantity","updatedAt") VALUES ('i','old-shelf',7,3,now());
           INSERT INTO cart_items(id,"userId","productId",quantity,"updatedAt") VALUES ('c','buyer','old-shelf',1,now());
           INSERT INTO orders(id,"orderNumber","userId",currency,subtotal,"totalAmount","updatedAt",status)
           VALUES ('o','LEGACY-01','buyer','USD',12,12,now(),'CONFIRMED');
           INSERT INTO payments(id,"orderId","paymentMethod",provider,amount,currency,status,"paidAt","receivedMinor","updatedAt")
           VALUES ('t','o','CREDIT_CARD','stripe',12,'USD','COMPLETED',now(),1200,now());''')
    snapshot(target, baseline)
    docker('exec', container, 'pg_dump', '-U', 'postgres', '-Fc', '-f', '/tmp/legacy.dump', target)
    # Exercise the actual additive protection migration on populated legacy tables.
    with tempfile.TemporaryDirectory() as directory:
        partial = Path(directory)
        shutil.copyfile('prisma/schema.prisma', partial / 'schema.prisma')
        shutil.copytree(migrations, partial / 'migrations',
                        ignore=lambda _, files: [f for f in files if f in history and f >= '20261231004000'])
        sp.run(['pnpm', 'exec', 'prisma', 'migrate', 'deploy', '--schema', str(partial / 'schema.prisma')],
               env=local, check=True, stdout=sp.DEVNULL)
    sql('''INSERT INTO translation_work(resource,field,locale,"sourceVersion","liveVersion",draft,state,operator,"updatedAt")
           VALUES ('product:old-shelf','name','ja-JP','v1','v2','旧稿','draft','legacy',now());
           INSERT INTO translation_decisions(key,resource,field,locale,"sourceVersion",text,action,operator)
           VALUES ('legacy','product:old-shelf','name','ja-JP','v1','旧版','publish','legacy');''')
    sql('''INSERT INTO translation_tasks (batch,key,operator,locale,resource,field,"sourceVersion",revision,state,"updatedAt")
           SELECT 'old',s,'legacy','ja-JP','product:old-shelf','name','v1','r',s,now()
           FROM unnest(ARRAY['done','running','queued']) as s;''')
    sql('''INSERT INTO catalog_translations(resource,field,locale,text,"sourceVersion",published,"updatedAt")
           VALUES ('category:cat','name','en-US','Furniture','manual-v1',true,now());
           INSERT INTO search_prompt_configs(id,revision,config) VALUES ('global',2,
           '{"zh":"搜索","en":"Find","items":[{"kind":"product","target":"old-shelf","enabled":true,
             "order":0,"zh":"旧书架","en":"Shelf","zhAliases":"家具","enAliases":"Books"}]}');''')

    def localized(name):
        row = sql('''SELECT t.text,t."sourceVersion",t.published,s.revision,s.config#>>'{items,0,zh}',
                     s.config#>>'{items,0,en}',s.config#>>'{items,0,enAliases}',p.slug,o.status
                     FROM catalog_translations t CROSS JOIN search_prompt_configs s
                     JOIN products p ON p.id=(s.config#>>'{items,0,target}') CROSS JOIN orders o
                     WHERE t.resource='category:cat' AND t.locale='en-US' AND t.field='name'
                     AND s.id='global' AND o.id='o' ''', name)
        assert row == 'Furniture|manual-v1|t|2|旧书架|Shelf|Books|legacy-shelf|CONFIRMED', row
        print('PASS legacy manual copy, search and order', name, row, flush=True)

    intermediate = [v for v in history if v < '20261231004000']
    snapshot(target, intermediate)
    localized(target)
    docker('exec', container, 'pg_dump', '-U', 'postgres', '-Fc', '-f', '/tmp/localized.dump', target)
    for iteration in range(2):
        sp.run(['pnpm', 'db:migrate:deploy'], env=local, check=True, stdout=sp.DEVNULL)
        result = sp.check_output(['node', '--require', 'tsx/cjs', 'scripts/confirm-catalog-source.ts',
                                  'product', 'old-shelf', 'zh-CN', '--apply'], env=local, text=True)
        count = json.loads(result)['count']
        if (iteration == 0 and count < 1) or (iteration == 1 and count != 0):
            raise RuntimeError('Unexpected backfill count')
        print('PASS source confirmation', count, flush=True)
        snapshot(target, history)
        localized(target)
        assert sql("SELECT draft, locked, origin FROM translation_work WHERE operator='legacy'") == '旧稿|t|legacy'
        assert sql("SELECT text, origin FROM translation_decisions WHERE operator='legacy'") == '旧版|legacy'
        assert sql('''SELECT key,state,paused,coalesce(receipt,'-') FROM translation_tasks
                      WHERE batch='old' AND "businessKey" IS NULL ORDER BY key''').splitlines() == [
            'done|done|f|-','queued|failed|t|-','running|failed|t|unknown']
        print('PASS protected legacy draft, history and quarantined jobs', flush=True)
    create(restored)
    docker('exec', container, 'pg_restore', '-U', 'postgres', '--exit-on-error', '-d', restored, '/tmp/legacy.dump')
    snapshot(restored, baseline)
    copy = 'yoyo_localized_restore_test'
    create(copy)
    docker('exec', container, 'pg_restore', '-U', 'postgres', '--exit-on-error', '-d', copy, '/tmp/localized.dump')
    snapshot(copy, intermediate)
    localized(copy)
    return local


def check_preflight(container, env):
    def expect(code, url=None):
        config = dict(env, YOYO_DATABASE_URL=url) if url else env
        result = sp.run(['node', '--require', 'tsx/cjs', 'scripts/check-commerce-db.cjs'],
                        env=config, capture_output=True, text=True, timeout=60)
        assert result.returncode == code, 'Unexpected commerce preflight result'
        assert 'postgresql:' not in result.stdout + result.stderr
        return json.loads(result.stdout)

    url = env['DATABASE_URL'].split('?')[0]
    assert expect(2)['error'] == 'INVALID_TARGET'  # Never fall back to DATABASE_URL.
    for invalid in (url + '_other', url + '?schema=other', url + '?host=other'):
        assert expect(2, invalid)['error'] == 'INVALID_TARGET'
    empty = expect(1, url)
    assert empty['schemaReady'] and empty['destinations'] == 0
    def sql(query):
        docker('exec', container, 'psql', '-XAt', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres',
               '-d', 'yoyo_preflight_test', '-c', query)
    sql('''INSERT INTO market_configs (id,"countryCode","countryName","taxRate","dutyRate","insuranceRate","quoteTtlSeconds","updatedAt")
           VALUES ('test','US','Test',0,0,0,90,now());
           INSERT INTO shipping_zones (id,code,name,"marketId","baseFee","updatedAt")
           VALUES ('test','test','Test','test',0,now());''')
    assert expect(0, url)['destinations'] == 1
    sql('DROP INDEX cart_items_no_variant_key')
    broken = expect(1, url)
    assert not broken['schemaReady'] and not broken['cartIndex']
    sql('ALTER TABLE market_configs RENAME COLUMN "insuranceRate" TO hidden_rate')
    assert expect(1, url)['unexpectedDiffLines'] > 0
    print('PASS commerce preflight: target, history, market and partial index gates', flush=True)


def browser(db, env):
    port, script = CASES[db]
    url = f"http://{'localhost' if db in ('guest', 'locale') else LOCAL}:{port}"
    secret = secrets.token_hex(32)
    env = dict(env, AUTH_URL=url, AUTH_SECRET=secret, NEXTAUTH_SECRET=secret)
    with socket.socket() as sock:
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        sock.bind((LOCAL, port))  # Refuse to test an unrelated running service.
    args = ['pnpm', 'exec', 'next', 'start', '--hostname', LOCAL, '--port', str(port)]
    app = sp.Popen(args, env=env, start_new_session=True, stdout=sp.DEVNULL, stderr=sp.STDOUT)
    try:
        for _ in range(100):
            if app.poll() is not None:
                raise RuntimeError(f'{db}: server exited')
            with socket.socket() as sock:
                if sock.connect_ex((LOCAL, port)) == 0:
                    break
            time.sleep(.15)
        else:
            raise RuntimeError(f'{db}: startup timeout')
        preload = ['--require', 'tsx/cjs'] if db in ('reserve', 'variant', 'promotions', 'backfill') else []
        # Catalog now exercises the translation workers and publication flows too.
        timeout = 900 if db in ('catalog', 'analytics') else 240
        if db == 'l10n_journey':
            env.update(YOYO_L10N_JOURNEY_TEST='1', JOURNEY_PID=str(app.pid),
                       JOURNEY_SHA=sp.check_output(['git', 'rev-parse', 'HEAD'], text=True).strip())
            timeout = 1200
        sp.run(['node', *preload, f'tests/e2e/{script}.cjs'], env=env, check=True, timeout=timeout)
        print('PASS browser', db, flush=True)
    finally:
        if app.poll() is None:
            os.killpg(app.pid, signal.SIGTERM)
            app.wait(timeout=15)


def run(only, early_paid):
    # Never load the caller's payment, SMTP, storage or database configuration.
    if any((ROOT / f).exists() for f in ('.env', '.env.local', '.env.production', '.env.production.local', '.env.test', '.env.test.local', 'prisma/.env')):
        raise RuntimeError('Use an isolated checkout without dotenv files')
    env = {k: os.environ[k] for k in ('HOME', 'PATH', 'NODE_PATH', 'TMPDIR', 'LANG') if k in os.environ}
    env.update(NEXT_TELEMETRY_DISABLED='1', NEXT_PUBLIC_APP_URL='http://127.0.0.1:35016',
               STRIPE_PUBLIC_KEY='pk_test_checkoutFixture',
               NEXT_PUBLIC_SHOPPING_ANALYTICS='1', SHOPPING_ANALYTICS='1', YOYO_FUNNEL_E2E='1', YOYO_JOURNEY='1')
    env['YOYO_TRANSLATION_TRIGGER'] = secrets.token_hex(32)
    if early_paid:
        env['YOYO_EARLY_PAID'] = '1'
    sp.run(['node', '-e', "require('playwright')"], env=env, check=True)
    suites = {test.name.split('.')[0] for test in Path('src').rglob('*.integration.test.ts')}
    expected = (set(JEST) - {'address', 'reserve'}) | {'shipping', 'reservations'}
    if suites != expected:
        raise RuntimeError('Update database routing for ' + str(suites ^ expected))
    endpoint = docker('context', 'inspect', '--format', '{{.Endpoints.docker.Host}}')
    if not endpoint.startswith('unix:') or os.getenv('DOCKER_HOST'):
        raise RuntimeError('A local Docker context is required')
    container = docker('run', '--pull=never', '--rm', '-d', '-p', '127.0.0.1::5432',
                       '-e', 'POSTGRES_HOST_AUTH_METHOD=trust', IMAGE)
    print('Isolated batch', container[:12], flush=True)
    try:
        port = int(docker('port', container, '5432/tcp').split(':')[-1])
        for _ in range(90):
            if not sp.call(['docker', 'exec', container, 'pg_isready', '-h', LOCAL, '-U', 'postgres'], stdout=sp.DEVNULL):
                break
            time.sleep(.2)
        else:
            raise RuntimeError('Database unavailable')
        base = f'postgresql://postgres@{LOCAL}:{port}/'
        def create(name, template='template0'):
            docker('exec', container, 'createdb', '-U', 'postgres', '-T', template, name)
        create('shopping_template')
        env['DATABASE_URL'] = base + 'shopping_template'
        sp.run(['pnpm', 'db:migrate:deploy'], env=env, check=True)
        check_schema(container, env)
        sp.run(['pnpm', 'build'], env=env, check=True)
        def prepare(db, slow=False):
            if db == 'upgrade':
                return check_upgrade(container, base, env, create)
            name = f'yoyo_{db}_test'
            create(name, 'shopping_template')
            connection = base + name + '?connection_limit=5' + ('&socket_timeout=2' if slow else '')
            return dict(env, DATABASE_URL=connection, **{f'YOYO_{db.upper()}_TEST': '1'})
        if not only or 'legacy' in only:
            check_preflight(container, prepare('preflight'))
        if not only or 'jest' in only:
            for db in JEST:
                suffix = 'reservations' if db == 'reserve' else db
                tests = [] if db == 'address' else [suffix + '.integration']
                sp.run(['pnpm', 'exec', 'jest', '--runInBand', '--silent', *tests], env=prepare(db), check=True)
                # Browser cases with the same required DB name must start from an empty store.
                docker('exec', container, 'dropdb', '-U', 'postgres', f'yoyo_{db}_test')
        if only:
            only = set(only).union(*(SEGMENTS.get(key, '').split() for key in only))
        if only and 'l10n_journey' in only:
            only.add('upgrade')
        if only and 'catalog' in only:
            only.add('backfill')
        cases = [key for key in CASES if not only or key in only]
        with concurrent.futures.ThreadPoolExecutor(2) as pool:
            jobs = {key: pool.submit(browser, key, prepare(key, key in ('home', 'catalog', 'indexing'))) for key in cases if key != 'l10n_journey'}
            failed = []
            for key, job in jobs.items():
                if job.exception():
                    print('FAIL browser', key, job.exception(), flush=True)
                    failed.append(key)
            # The worker deliberately accepts ONLY yoyo_catalog_test on loopback.
            # Run last, under the original guard and on a new copy of the template.
            if 'l10n_journey' in cases:
                if 'catalog' in cases:
                    docker('exec', container, 'psql', '-U', 'postgres', '-d', 'postgres',
                           '-c', 'ALTER DATABASE yoyo_catalog_test RENAME TO finished_catalog')
                try:
                    browser('l10n_journey', prepare('catalog'))
                except Exception as error:
                    print('FAIL browser l10n_journey', error, flush=True)
                    failed.append('l10n_journey')
            if failed:
                raise RuntimeError('Browser failures: ' + ', '.join(failed))
    finally:
        docker('stop', container)
        # --rm can complete just after stop returns. Verify actual removal.
        for _ in range(20):
            if not docker('ps', '-aq', '--filter', 'id=' + container):
                break
            time.sleep(.1)
        else:
            raise RuntimeError('Check cleanup of isolated batch ' + container[:12])
        print('Cleaned batch', container[:12], flush=True)


if __name__ == '__main__':
    os.chdir(ROOT)
    parser = argparse.ArgumentParser()
    parser.add_argument('--only', nargs='+', choices=[*CASES, 'jest'])
    parser.add_argument('--early-paid', action='store_true', help='Settle the simulated payment before the browser returns')
    options = parser.parse_args()
    run(options.only, options.early_paid)
