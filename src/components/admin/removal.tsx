'use client';

import { toast } from 'sonner';
import { useRemovalSelection } from '@/components/ui/removal-selection';

interface AdminRemoval {
  name: string;
  scope?: string;
  disabled?: boolean;
  note?: string;
  endpoint?: string;
  onRemoved: (ids: string[]) => void | Promise<void>;
}

// Use the original per-record routes: authorization, audit and business checks
// differ by resource. Avoid sending a burst of writes or reloading per row.
export async function deleteAdminRows(ids: string[], endpoint: string, name: string) {
  const removed: string[] = [];
  let reason = '';
  for (const id of ids) {
    try {
      const response = await fetch(endpoint + encodeURIComponent(id), {
        method: 'DELETE',
        headers: { 'x-bulk-delete': '1' },
      });
      const result = await response.json();
      // Older footer section/link routes return a message without a success flag.
      const messageOnly = result.success === undefined && result.message && !result.error;
      if (response.ok && (result.success === true || messageOnly)) {
        removed.push(id);
      } else {
        reason ||= result.message || result.error || '请检查记录状态';
        if ([401, 403, 429].includes(response.status)) break;
      }
    } catch {
      reason = '网络异常，请刷新核对结果';
      break;
    }
  }
  if (removed.length === ids.length) toast.success(`已删除 ${removed.length} 项${name}`);
  else toast.error(`已删除 ${removed.length} 项，${ids.length - removed.length} 项未确认删除。${reason}`);
  return removed;
}

export function useAdminRemoval(ids: string[], options: AdminRemoval) {
  const { name, note, scope, disabled, endpoint, onRemoved } = options;
  const selection = useRemovalSelection(ids, {
    scope, disabled,
    labels: {
      all: `全选当前${name}`,
      action: '批量删除',
      description: count => `确定删除所选的 ${count} 项${name}吗？${note ?? ''}${endpoint ? '此操作无法撤销。' : '保存配置后生效。'}`,
      confirm: '确认删除',
      cancel: '取消',
      error: '操作未完成，请刷新核对结果',
    },
    remove: async selected => {
      if (endpoint) {
        const removed = await deleteAdminRows(selected, endpoint, name);
        await onRemoved(removed);
      } else {
        await onRemoved(selected);
        toast.success(`已移除 ${selected.length} 项${name}，请保存配置`);
      }
    },
  });
  return {
    ...selection,
    box: (id: string, label: string) => selection.box(id, `选择${name} ${label}`),
  };
}
