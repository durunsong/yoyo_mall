'use client';
import { useAdminRemoval } from '@/components/admin/removal';
import { MerchTranslations } from '../translations/resource-translations';
import { usePageRead } from '@/components/admin/page-refresh';
import { AdminReadError } from '@/components/admin/read-error';

import { HomePreview, ReleasePanel, type Preview } from './release-panel';
import { featureConfig, featureType } from '@/lib/home-feature';
import { CampaignFields } from '@/components/admin/campaign-editor';
import { fields, type Translations } from '@/lib/i18n/campaign';
import type { Locale } from '@/lib/i18n/locale';
import { useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { HomeConfigSkeleton } from '@/components/admin/admin-skeleton';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Loader2, GripVertical, Trash2, Save, Eye, Settings, Package, Grid3x3, Image as ImageIcon, Tag, Lightbulb } from 'lucide-react';
import { toast } from 'sonner';
import {
  HomePageModule,
  ProductSectionConfig,
  CategoryNavOptions,
  BannerOptions,
} from '@/types/home-config';

// 可拖拽的模块项组件
function SortableModuleItem({
  module,
  checkbox,
  onEdit,
  onDelete,
  onToggle,
}: {
  module: HomePageModule;
  checkbox: React.ReactNode;
  onEdit: () => void;
  onDelete: () => void;
  onToggle: (enabled: boolean) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: module.id,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  // 获取模块类型的中文名称和图标
  const getModuleInfo = (type: string) => {
    const infoMap: Record<string, { name: string; icon: React.ReactNode; color: string }> = {
      banner: { name: '轮播图', icon: <ImageIcon aria-hidden className="h-4 w-4" />, color: 'text-blue-500' },
      'category-nav': { name: '分类导航', icon: <Grid3x3 className="h-4 w-4" />, color: 'text-purple-500' },
      'product-section': { name: '商品模块', icon: <Package className="h-4 w-4" />, color: 'text-green-500' },
      'promo-banner': { name: '促销横幅', icon: <Tag className="h-4 w-4" />, color: 'text-orange-500' },
      'brand-showcase': { name: '品牌展示', icon: <Grid3x3 className="h-4 w-4" />, color: 'text-pink-500' },
      'content-cards': { name: '内容卡片', icon: <Grid3x3 className="h-4 w-4" />, color: 'text-indigo-500' },
    };
    return infoMap[type] || { name: type, icon: <Grid3x3 className="h-4 w-4" />, color: 'text-gray-500' };
  };

  const moduleInfo = getModuleInfo(module.type);

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`flex items-center gap-1.5 rounded-lg border bg-card p-2 sm:gap-3 sm:p-4 transition-shadow hover:shadow-md ${
        !module.enabled ? 'opacity-50' : ''
      }`}
    >
      {checkbox}
      <button
        {...attributes}
        {...listeners}
        aria-label={`移动${moduleInfo.name}`}
        className="cursor-grab text-gray-400 hover:text-gray-600 active:cursor-grabbing"
      >
        <GripVertical className="h-5 w-5" />
      </button>

      <div className={`${moduleInfo.color}`}>{moduleInfo.icon}</div>

      <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{moduleInfo.name}</span>
          {module.type === 'product-section' && (
            <span className="text-sm text-gray-500">
              · {(module.config as ProductSectionConfig).title || '精选商品'}
            </span>
          )}
          {featureType.safeParse(module.type).success && (
            <span className="text-sm text-muted-foreground">
              · {module.config && typeof module.config === 'object' && 'confirmed' in module.config && module.config.confirmed && typeof module.config.title === 'string' ? module.config.title : '待确认，不展示'}
            </span>
          )}
        </div>
        <div className="text-xs text-gray-400">
          {module.type === 'product-section' &&
            `${(module.config as ProductSectionConfig).limit} 个商品 · ${(module.config as ProductSectionConfig).layout || 'grid'} 布局`}
        </div>
      </div>

      <Switch aria-label={`启用${moduleInfo.name}`} checked={module.enabled} onCheckedChange={onToggle} />

      <Button aria-label={`编辑${moduleInfo.name}`} variant="outline" size="sm" onClick={onEdit}>
        <Settings className="h-4 w-4" />
      </Button>

      <Button aria-label={`删除${moduleInfo.name}`} variant="outline" size="sm" onClick={onDelete} className="hover:bg-red-50">
        <Trash2 className="h-4 w-4 text-red-500" />
      </Button>
    </div>
  );
}

type EditorFields = Partial<Omit<ProductSectionConfig, 'type'> & CategoryNavOptions & BannerOptions> & {
  type?: string;
  description?: string;
  imageUrl?: string;
  linkUrl?: string;
  confirmed?: boolean;
};

// 模块编辑对话框
function ModuleEditDialog({
  module,
  onClose,
  onSave: submit,
  fallback,
}: {
  fallback: Locale;
  module: HomePageModule;
  onClose: () => void;
  onSave: (config: HomePageModule['config'], translations: Translations) => void;
}) {
  const [translations, setTranslations] = useState(module.translations ?? {});
  const onSave = (data: HomePageModule['config']) => submit(data, translations);
  const [config, setConfig] = useState<EditorFields>(() => {
    if (module.type === 'banner') return { autoplay: false, interval: 5, ...(!Array.isArray(module.config) && module.config) };
    if (module.type === 'category-nav') return { limit: 8, ...(!Array.isArray(module.config) && module.config) };
    if (featureType.safeParse(module.type).success) {
      const source = module.config && typeof module.config === 'object' && !Array.isArray(module.config) ? module.config : {};
      return { ...source, title: 'title' in source ? source.title : '',
        imageUrl: 'imageUrl' in source ? source.imageUrl : 'image' in source ? source.image : '',
        linkUrl: 'linkUrl' in source ? source.linkUrl : 'link' in source ? source.link : '',
      };
    }
    if (Array.isArray(module.config)) return {};
    return module.type === 'product-section' ? { limit: 10, ...module.config } : module.config;
  });

  const handleSave = () => {
    if (module.type === 'product-section') {
      if (!Number.isInteger(config.limit) || !config.limit || config.limit < 1 || config.limit > 50) {
        toast.error('商品数量应为 1 至 50 的整数');
        return;
      }
      const productIds = config.productIds?.map(id => id.trim()).filter(Boolean) ?? [];
      onSave({ ...(module.config as ProductSectionConfig), ...config, productIds } as ProductSectionConfig);
    } else if (module.type === 'banner') {
      const { autoplay = false, interval } = config;
      if (!interval || !Number.isInteger(interval) || interval < 3 || interval > 10) {
        toast.error('轮播间隔应为 3 至 10 秒');
        return;
      }
      onSave({ ...config, autoplay, interval });
    } else if (module.type === 'category-nav') {
      const { title = '', displayType = 'grid', limit, showIcon = true } = config;
      if (!limit || !Number.isInteger(limit) || limit < 4 || limit > 20) {
        toast.error('分类数量应为 4 至 20 的整数');
        return;
      }
      onSave({ ...config, title, displayType, limit, showIcon });
    } else {
      const parsed = featureConfig.safeParse(config);
      if (!parsed.success || (config.imageUrl && !parsed.data.imageUrl)) {
        toast.error('请填写标题、有效的商品或分类地址，并确认前台展示');
        return;
      }
      onSave({ ...config, ...parsed.data });
    }
    onClose();
  };

  // 渲染不同类型模块的编辑表单
  const renderConfigForm = () => {
    switch (module.type) {
      case 'product-section':
        return (
          <div className="space-y-4">
            <div>
              <Label htmlFor="title">模块标题</Label>
              <Input
                id="title"
                value={config.title || ''}
                onChange={(e) => setConfig({ ...config, title: e.target.value })}
                placeholder="留空时按站点语言显示精选商品"
              />
            </div>
            <div>
              <Label htmlFor="subtitle">副标题（选填）</Label>
              <Input
                id="subtitle"
                value={config.subtitle || ''}
                onChange={(e) => setConfig({ ...config, subtitle: e.target.value })}
                placeholder="补充说明文字"
              />
            </div>
            <div>
              <Label htmlFor="type">商品类型</Label>
              <Select value={config.type || 'featured'} onValueChange={(v) => setConfig({ ...config, type: v })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="featured">精选商品</SelectItem>
                  <SelectItem disabled value="new">新品（暂不支持）</SelectItem>
                  <SelectItem disabled value="bestseller">畅销商品（暂不支持）</SelectItem>
                  <SelectItem disabled value="deals">特惠商品（暂不支持）</SelectItem>
                  <SelectItem disabled value="category">按分类（暂不支持）</SelectItem>
                  {config.type === 'custom' && <SelectItem value="custom">自定义商品</SelectItem>}
                  <SelectItem value="manual">手动选择</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {['featured', 'custom', 'manual'].includes(config.type ?? 'featured') && (
              <div>
                <Label htmlFor="home-product-ids">精选商品 ID（按展示顺序，用英文逗号分隔）</Label>
                <Input id="home-product-ids" value={config.productIds?.join(',') ?? ''}
                  onChange={event => setConfig({ ...config, productIds: event.target.value.split(',') })} />
                <p className="text-sm text-muted-foreground">仅展示已发布且可售的商品，留空不展示精选区。</p>
              </div>
            )}
            {config.type === 'category' && (
              <div>
                <Label htmlFor="categoryId">选择分类</Label>
                <Input
                  id="categoryId"
                  value={config.categoryId || ''}
                  onChange={(e) => setConfig({ ...config, categoryId: e.target.value })}
                  placeholder="分类ID"
                />
              </div>
            )}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="limit">显示数量</Label>
                <Input
                  id="limit"
                  className="max-w-48"
                  type="number"
                  value={config.limit ?? ''}
                  onChange={(e) => setConfig({ ...config, limit: e.target.value ? e.target.valueAsNumber : undefined })}
                  min={1}
                  max={50}
                />
              </div>
              <div>
                <Label htmlFor="columns">列数</Label>
                <Select
                  value={String(config.columns || 5)}
                  onValueChange={(v) => setConfig({ ...config, columns: Number(v) as ProductSectionConfig['columns'] })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="2">2列</SelectItem>
                    <SelectItem value="3">3列</SelectItem>
                    <SelectItem value="4">4列</SelectItem>
                    <SelectItem value="5">5列</SelectItem>
                    <SelectItem value="6">6列</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label htmlFor="layout">布局样式</Label>
              <Select value={config.layout === 'slider' ? 'carousel' : config.layout || 'grid'} onValueChange={(v) => setConfig({ ...config, layout: v as ProductSectionConfig['layout'] })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="grid">网格布局</SelectItem>
                  <SelectItem value="carousel">轮播布局</SelectItem>
                  <SelectItem value="list">列表布局</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-3 rounded-lg border p-4">
              <Label className="text-base font-medium">显示选项</Label>
              <div className="flex items-center justify-between">
                <Label htmlFor="showPrice" className="font-normal">
                  显示价格
                </Label>
                <Switch
                  id="showPrice"
                  checked={config.showPrice !== false}
                  onCheckedChange={(checked) => setConfig({ ...config, showPrice: checked })}
                />
              </div>
              <div className="flex items-center justify-between">
                <Label htmlFor="showRating" className="font-normal">
                  显示评分
                </Label>
                <Switch
                  id="showRating"
                  checked={config.showRating !== false}
                  onCheckedChange={(checked) => setConfig({ ...config, showRating: checked })}
                />
              </div>
              <div className="flex items-center justify-between">
                <Label htmlFor="showDiscount" className="font-normal">
                  显示折扣标签
                </Label>
                <Switch
                  id="showDiscount"
                  checked={config.showDiscount !== false}
                  onCheckedChange={(checked) => setConfig({ ...config, showDiscount: checked })}
                />
              </div>
            </div>
          </div>
        );

      case 'promo-banner':
      case 'brand-showcase':
      case 'content-cards':
        return (
          <div className="space-y-4">
            <Label htmlFor="title">展示标题（原文）</Label>
            <Input id="title" value={config.title ?? ''} onChange={e => setConfig({ ...config, title: e.target.value })} />
            <Label htmlFor="description">描述文字</Label>
            <Textarea id="description" value={config.description ?? ''} onChange={e => setConfig({ ...config, description: e.target.value })} />
            <Label htmlFor="imageUrl">图片地址（选填）</Label>
            <Input id="imageUrl" value={config.imageUrl ?? ''} onChange={e => setConfig({ ...config, imageUrl: e.target.value })} />
            <Label htmlFor="linkUrl">跳转链接</Label>
            <Input id="linkUrl" value={config.linkUrl ?? ''} onChange={e => setConfig({ ...config, linkUrl: e.target.value })} />
            <p className="text-xs text-muted-foreground">支持 /products、/products/商品ID 或 /products?category=分类ID。不可售的目标会自动隐藏。</p>
            <Label><input type="checkbox" checked={config.confirmed === true} onChange={e => setConfig({ ...config, confirmed: e.target.checked })} />确认前台展示</Label>
          </div>
        );

      case 'category-nav':
        return (
          <div className="space-y-4">
            <div>
              <Label htmlFor="title">模块标题</Label>
              <Input
                id="title"
                value={config.title ?? ''}
                placeholder="留空时使用站点语言"
                onChange={(e) => setConfig({ ...config, title: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="displayType">显示方式</Label>
              <Select
                value={config.displayType || 'grid'}
                onValueChange={(v) => setConfig({ ...config, displayType: v as CategoryNavOptions['displayType'] })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="grid">网格展示</SelectItem>
                  <SelectItem value="carousel">轮播展示</SelectItem>
                  <SelectItem value="list">列表展示</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="limit">显示数量</Label>
              <Input
                id="limit"
                className="max-w-48"
                type="number"
                value={config.limit ?? ''}
                onChange={(e) => setConfig({ ...config, limit: e.target.value ? e.target.valueAsNumber : undefined })}
                min={4}
                max={20}
              />
            </div>
            <div className="flex items-center justify-between">
              <Label htmlFor="showIcon" className="font-normal">
                显示分类标题图标
              </Label>
              <Switch
                id="showIcon"
                checked={config.showIcon !== false}
                onCheckedChange={(checked) => setConfig({ ...config, showIcon: checked })}
              />
            </div>
          </div>
        );

      case 'banner':
        return (
          <div className="space-y-4">
            <div className="rounded-lg border border-blue-200 bg-blue-50 p-4">
              <p className="text-sm text-blue-800">
                轮播图需要在 <strong>轮播图管理</strong> 页面进行配置。
              </p>
              <Button
                variant="link"
                className="mt-2 p-0 text-blue-600"
                onClick={() => window.open('/admin/home-config/banners', '_blank')}
              >
                前往轮播图管理 →
              </Button>
            </div>
            <div>
              <Label htmlFor="autoplay">自动播放</Label>
              <Switch
                id="autoplay"
                checked={config.autoplay === true}
                onCheckedChange={(checked) => setConfig({ ...config, autoplay: checked })}
              />
            </div>
            <div>
              <Label htmlFor="interval">切换间隔（秒）</Label>
              <Input
                id="interval"
                className="max-w-48"
                type="number"
                value={config.interval ?? ''}
                onChange={(e) => setConfig({ ...config, interval: e.target.value ? e.target.valueAsNumber : undefined })}
                min={3}
                max={10}
              />
            </div>
          </div>
        );

      default:
        return (
          <div className="py-8 text-center text-gray-500">
            <p>该模块类型暂无可配置项</p>
          </div>
        );
    }
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[600px]">
        <DialogHeader>
          <DialogTitle>编辑模块配置</DialogTitle>
          <DialogDescription>设置当前模块的展示内容和样式</DialogDescription>
        </DialogHeader>
        <div className="py-4">{renderConfigForm()}</div>
        {module.type !== 'banner' && Object.hasOwn(fields, module.type) && (
          <CampaignFields keys={fields[module.type]} original={config} translations={translations}
            onChange={setTranslations} fallback={fallback} />
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            取消
          </Button>
          <Button onClick={handleSave}>保存配置</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function HomeConfigPage() {
  const { status } = useSession();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [modules, setModules] = useState<HomePageModule[]>([]);
  const [fallback, setFallback] = useState<Locale>('en-US');
  const [version, setVersion] = useState('');
  const [attempt, retry] = useState(0);
  const [failed, setFailed] = useState(false);
  const [configId, setConfigId] = useState<string>('');
  const [editingModule, setEditingModule] = useState<HomePageModule | null>(null);

  const [scheduled, setScheduled] = useState(false);
  const [preview, setPreview] = useState<Preview>();
  const [previewing, setPreviewing] = useState(false);
  const showPreview = async () => {
    setPreviewing(true);
    try {
      const response = await fetch('/api/admin/home-config/preview', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ modules }),
      });
      if (!response.ok) throw new Error();
      setPreview(await response.json());
    } catch {
      toast.error('预览失败，请检查配置后重试');
    } finally {
      setPreviewing(false);
    }
  };

  // 拖拽传感器
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  // 加载配置
  const track = usePageRead();
  useEffect(() => {
    // The release panel owns the module draft while editing scheduled releases.
    if (status !== 'authenticated' || scheduled) return;
    const controller = new AbortController();
    const { signal } = controller;
    async function fetchConfig() {
      try {
        const response = await fetch('/api/admin/home-config', { signal });
        const result = await response.json();
        if (signal.aborted) return;
        if (!response.ok || !result.success) throw new Error('加载配置失败');
        setFailed(false);
        setFallback(result.fallback);
        setVersion(result.data.updatedAt);
        setConfigId(result.data?.id || '');
        setModules((result.data?.modules || []).sort((a: HomePageModule, b: HomePageModule) => a.order - b.order));
      } catch (error) {
        if (signal.aborted) return;
        console.error('加载配置失败:', error);
        setFailed(true);
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    }
    track(fetchConfig());
    return () => controller.abort();
  }, [status, attempt, scheduled, track]);

  // 拖拽结束处理
  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;

    if (over && active.id !== over.id) {
      setModules((items) => {
        const oldIndex = items.findIndex((item) => item.id === active.id);
        const newIndex = items.findIndex((item) => item.id === over.id);
        const newItems = arrayMove(items, oldIndex, newIndex);

        // 更新 order 字段
        return newItems.map((item, index) => ({
          ...item,
          order: index + 1,
        }));
      });
      toast.success('模块顺序已调整');
    }
  };

  // 添加新模块
  const addModule = (type: HomePageModule['type']) => {
    const newModule: HomePageModule = {
      id: `module-${crypto.randomUUID()}`,
      type,
      order: Math.max(0, ...modules.map(m => m.order)) + 1,
      enabled: true,
      config: getDefaultConfig(type),
    };

    if (!featureType.safeParse(type).success) setModules([...modules, newModule]);
    if (!featureType.safeParse(type).success) toast.success('模块已添加，请配置相关信息');
    
    // 自动打开编辑对话框
    setEditingModule(newModule);
  };

  // 获取默认配置
  const getDefaultConfig = (type: HomePageModule['type']): HomePageModule['config'] => {
    switch (type) {
      case 'product-section':
        return {
          id: `config-${crypto.randomUUID()}`,
          title: '',
          subtitle: '',
          type: 'featured',
          limit: 10,
          layout: 'grid',
          columns: 5,
          showPrice: true,
          showRating: true,
          showDiscount: true,
          order: 1,
          enabled: true,
        } as ProductSectionConfig;
      case 'banner':
        return { autoplay: false, interval: 5 };
      case 'category-nav':
        return { title: '', displayType: 'grid', showIcon: true, limit: 8 };
      default:
        return [];
    }
  };

  const removal = useAdminRemoval(modules.map(row => row.id), {
    name: '首页模块',
    scope: configId,
    disabled: saving,
    onRemoved: ids => setModules(items => items.filter(m => !ids.includes(m.id))
      .map((m, index) => ({ ...m, order: index + 1 }))),
  });

  // 删除模块
  const deleteModule = (id: string) => {
    setModules(items => items.filter(m => m.id !== id).map((m, index) => ({ ...m, order: index + 1 })));
    toast.success('模块已删除');
  };

  // 切换模块启用状态
  const toggleModule = (id: string, enabled: boolean) => {
    setModules(modules.map((m) => (m.id === id ? { ...m, enabled } : m)));
    toast.success(enabled ? '模块已启用' : '模块已禁用');
  };

  // 编辑模块
  const editModule = (module: HomePageModule) => {
    setEditingModule(module);
  };

  // 保存模块配置
  const saveModuleConfig = (config: HomePageModule['config'], translations: Translations) => {
    if (!editingModule) return;

    setModules(
      (modules.some(m => m.id === editingModule.id) ? modules : [...modules, editingModule]).map((m) =>
        m.id === editingModule.id
          ? { ...m, config, translations }
          : m
      )
    );
    toast.success('模块已更新，请保存首页配置后发布');
  };

  // 保存整体配置
  const saveConfig = async () => {
    try {
      setSaving(true);

      const method = configId ? 'PUT' : 'POST';
      const body = configId ? { id: configId, modules, updatedAt: version } : { modules };

      const response = await fetch('/api/admin/home-config', {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      const result = await response.json();

      if (result.success) {
        toast.success('保存成功！首页配置已更新');
        if (result.data?.id) {
          setConfigId(result.data.id);
          setVersion(result.data.updatedAt);
          setModules(result.data.modules);
        }
      } else {
        toast.error(result.error || '保存失败');
      }
    } catch (error) {
      console.error('保存配置失败:', error);
      toast.error('保存失败，请重试');
    } finally {
      setSaving(false);
    }
  };

  if (failed) return <AdminReadError title={['首页配置加载失败', 'Could not load homepage settings']} retry={() => {
    setFailed(false);
    setLoading(true);
    retry(n => n + 1);
  }} />;
  if (!loading && modules.some(module => !module.id?.trim())) return <div className="space-y-4">
    <p>旧版模块需要先保存唯一标识，才能调整顺序和编辑翻译。此操作保留现有文案、图片和商品。</p>
    <Button disabled={saving} onClick={saveConfig}>为旧模块补充标识</Button>
  </div>;
  if (loading) {
    return (
      <>
        <HomeConfigSkeleton />
      </>
    );
  }

  return (
    <>
      <div className="space-y-6">
        {/* 页面头部 */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">首页配置</h1>
            <p className="mt-1 text-gray-500">拖拽调整模块顺序，自由配置首页布局 · 当前共 {modules.length} 个模块</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" disabled={previewing} onClick={showPreview}>
              <Eye className="mr-2 h-4 w-4" />
              预览首页
            </Button>
            <Button onClick={saveConfig} disabled={saving || scheduled}>
              {saving ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  保存中...
                </>
              ) : (
                <>
                  <Save className="mr-2 h-4 w-4" />
                  保存配置
                </>
              )}
            </Button>
          </div>
        </div>

        <MerchTranslations group="首页" />
        <ReleasePanel modules={modules} load={setModules} scheduled={scheduled} start={() => setScheduled(true)} />
        {/* 提示信息 */}
        {modules.length === 0 && (
          <div className="rounded-lg border border-blue-200 bg-blue-50 p-6 text-center">
            <p className="text-blue-800">
              👋 欢迎使用首页配置！从右侧添加模块开始构建您的电商首页
            </p>
          </div>
        )}

        {/* 主要内容 */}
        <div className="grid gap-6 lg:grid-cols-3">
          {/* 左侧：模块列表 */}
          <div className="lg:col-span-2">
            <Card>
              <CardHeader>
                <CardTitle>页面模块</CardTitle>
                <CardDescription>
                  拖拽 <GripVertical className="inline h-4 w-4" /> 图标调整模块顺序
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 px-3 sm:px-6">
                {removal.bar}
                {modules.length === 0 ? (
                  <div className="py-16 text-center text-gray-400">
                    <Package className="mx-auto mb-4 h-12 w-12" />
                    <p className="text-lg">暂无模块</p>
                    <p className="mt-1 text-sm">请从右侧添加模块</p>
                  </div>
                ) : (
                  <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                    <SortableContext items={modules} strategy={verticalListSortingStrategy}>
                      {modules.map((module) => (
                        <SortableModuleItem
                          key={module.id}
                          module={module}
                          checkbox={removal.box(module.id, String(module.order))}
                          onEdit={() => editModule(module)}
                          onDelete={() => deleteModule(module.id)}
                          onToggle={(enabled) => toggleModule(module.id, enabled)}
                        />
                      ))}
                    </SortableContext>
                  </DndContext>
                )}
              </CardContent>
            </Card>
          </div>

          {/* 右侧：添加模块 */}
          <div>
            <Card>
              <CardHeader>
                <CardTitle>添加模块</CardTitle>
                <CardDescription>选择要添加的模块类型</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                <Button
                  variant="outline"
                  className="w-full justify-start text-blue-600 hover:bg-blue-50"
                  disabled={modules.some(m => m.type === 'banner')}
                  onClick={() => addModule('banner')}
                >
                  <ImageIcon aria-hidden className="mr-2 h-4 w-4" />
                  轮播图
                </Button>
                <Button
                  variant="outline"
                  className="w-full justify-start text-purple-600 hover:bg-purple-50"
                  disabled={modules.some(m => m.type === 'category-nav')}
                  onClick={() => addModule('category-nav')}
                >
                  <Grid3x3 className="mr-2 h-4 w-4" />
                  分类导航
                </Button>
                <Button
                  variant="outline"
                  className="w-full justify-start text-green-600 hover:bg-green-50"
                  onClick={() => addModule('product-section')}
                >
                  <Package className="mr-2 h-4 w-4" />
                  商品模块
                </Button>
                <Button
                  variant="outline"
                  className="w-full justify-start text-orange-600 hover:bg-orange-50"
                  onClick={() => addModule('promo-banner')}
                >
                  <Tag className="mr-2 h-4 w-4" />
                  促销横幅
                </Button>
                <Button
                  variant="outline"
                  className="w-full justify-start text-pink-600 hover:bg-pink-50"
                  onClick={() => addModule('brand-showcase')}
                >
                  <Grid3x3 className="mr-2 h-4 w-4" />
                  品牌展示
                </Button>
                <Button
                  variant="outline"
                  className="w-full justify-start text-indigo-600 hover:bg-indigo-50"
                  onClick={() => addModule('content-cards')}
                >
                  <Grid3x3 className="mr-2 h-4 w-4" />
                  内容卡片
                </Button>
              </CardContent>
            </Card>

            {/* 快速操作 */}
            <Card className="mt-4">
              <CardHeader>
                <CardTitle>快速跳转</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <Button
                  variant="outline"
                  className="w-full justify-start"
                  onClick={() => router.push('/admin/home-config/banners')}
                >
                  管理轮播图
                </Button>
                <Button
                  variant="outline"
                  className="w-full justify-start"
                  onClick={() => router.push('/admin/products#categories')}
                >
                  管理分类
                </Button>
                <Button
                  variant="outline"
                  className="w-full justify-start"
                  onClick={() => router.push('/admin/products')}
                >
                  管理商品
                </Button>
              </CardContent>
            </Card>

            {/* 使用提示 */}
            <Card className="mt-4 border-green-200 bg-green-50">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-sm text-green-800">
                  <Lightbulb className="h-4 w-4" aria-hidden="true" />
                  使用提示
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs text-green-700">
                <p>• 商品按手选 ID 顺序展示，跨模块自动去重</p>
                <p>• 促销横幅、品牌和内容卡片需编辑确认后才会展示</p>
                <p>• 拖拽调整各模块的显示顺序</p>
                <p>• 禁用模块不会删除配置</p>
              </CardContent>
            </Card>
          </div>
        </div>

        {preview && <Dialog open onOpenChange={() => setPreview(undefined)}>
          <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[90vw]">
            <DialogHeader>
              <DialogTitle>首页预览</DialogTitle>
              <DialogDescription>按商城当前语言和市场预览。定时版本请在投放面板查看快照。</DialogDescription>
            </DialogHeader>
            <HomePreview {...preview} />
          </DialogContent>
        </Dialog>}
        {/* 模块编辑对话框 */}
        {editingModule && (
          <ModuleEditDialog
            key={editingModule.id}
            fallback={fallback}
            module={editingModule}
            onClose={() => setEditingModule(null)}
            onSave={saveModuleConfig}
          />
        )}
      </div>
    </>
  );
}
