/**
 * 购物车徽章组件 - shadcn/ui版本
 * 显示购物车商品数量
 */

'use client';

import { ShoppingCart } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CountBadge } from '@/components/ui/count-badge';

interface ShoppingCartBadgeProps {
  count?: number;
  onClick?: () => void;
}

export default function ShoppingCartBadge({ 
  count = 0, 
  onClick, 
}: ShoppingCartBadgeProps) {
  return (
    <Button 
      variant="ghost" 
      size="icon" 
      className="relative h-10 w-10"
      onClick={onClick}
    >
      <CountBadge count={count}>
        <ShoppingCart className="h-5 w-5" />
      </CountBadge>
    </Button>
  );
}
