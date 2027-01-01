import { maxAgreementBytes } from '@/lib/agreements';

const tooLarge = '转换后的文档超过 3 MB，请压缩图片或拆分文档。';

async function pdfHtml(file: File) {
  const pdf = await import('pdfjs-dist');
  pdf.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url,
  ).toString();
  const task = pdf.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    isEvalSupported: false,
    useSystemFonts: true,
    maxImageSize: 16000000,
  });
  try {
    const doc = await task.promise;
    if (doc.numPages > 40)
      throw new Error('PDF 最多支持 40 页，请拆分后导入。');
    let images = '';
    let text = '';
    let allPagesHaveText = true;
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) throw new Error('当前浏览器无法处理 PDF。');
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({
        scale: Math.min(1240 / base.width, 2000 / base.height),
      });
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await page.render({ canvasContext: context, viewport }).promise;
      images +=
        '<img alt="Page ' +
        i +
        '" src="' +
        canvas.toDataURL('image/webp', 0.84) +
        '">';
      if (images.length > maxAgreementBytes) throw new Error(tooLarge);
      const { items } = await page.getTextContent();
      const paragraph = document.createElement('p');
      paragraph.textContent = items
        .map(item => ('str' in item ? item.str + (item.hasEOL ? ' ' : '') : ''))
        .join('')
        .trim();
      if (paragraph.textContent) text += paragraph.outerHTML;
      else allPagesHaveText = false;
      page.cleanup();
    }
    return (
      (allPagesHaveText && text ? '<section>' + text + '</section>' : '') +
      '<figure>' +
      images +
      '</figure>'
    );
  } finally {
    await task.destroy();
  }
}

async function convert(file: File) {
  const ext = file.name.split('.').pop()?.toLowerCase();
  if (ext === 'pdf') return pdfHtml(file);
  if (ext === 'docx') {
    const mammoth = await import('mammoth');
    return (
      await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() })
    ).value;
  }
  if (ext === 'doc') throw new Error('请先将旧版 Word 文档另存为 .docx。');
  if (!ext || !['md', 'markdown', 'html', 'htm'].includes(ext))
    throw new Error('请使用 PDF、DOCX、Markdown 或 HTML 文件。');
  const source = new TextDecoder('utf-8', { fatal: true }).decode(
    await file.arrayBuffer(),
  );
  if (source.includes('\0')) throw new Error('请使用 UTF-8 文本。');
  if (ext === 'html' || ext === 'htm') return source;
  const { marked } = await import('marked');
  return marked.parse(source);
}

export async function importAgreement(file: File) {
  if (!file.size || file.size > 10 * 1024 * 1024)
    throw new Error('请选择不超过 10 MB 的非空文件。');
  const html = await convert(file);
  if (new Blob([html]).size > maxAgreementBytes) throw new Error(tooLarge);
  const response = await fetch('/api/admin/service-releases', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ html }),
  });
  if (!response.ok)
    throw new Error('文档预览失败，请检查正文、文件大小和登录状态。');
  return (await response.json()).body as string;
}
