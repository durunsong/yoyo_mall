export type ProductImage = {
  id: string;
  url: string;
  alt: string | null;
  sortOrder: number;
};

export type HomepageProduct = {
  requiresVariant?: boolean;
  id: string;
  name: string;
  slug: string;
  price: number;
  originalPrice?: number;
  currency: string;
  shortDesc?: string | null;
  image?: string;
  images: ProductImage[];
  rating: number;
  reviews: number;
  inStock: boolean;
  availableQuantity: number;
  allowOutOfStock: boolean;
  tags: string[];
  originCountry?: string | null;
  hsCode?: string | null;
  materials?: string[];
  netWeight?: number | null;
  volumetricWeight?: number | null;
};

export type ProductDetailReview = {
  id: string;
  rating: number;
  title: string | null;
  content: string | null;
  user: {
    id: string;
    name: string | null;
    avatar: string | null;
  };
  createdAt: string;
};

export type ProductDetailData = ReturnType<typeof import('@/lib/server/variants').productOptions> & {
  marketKey?: string;
  priceVersion?: string;
  priceUnavailable?: boolean;
  trackInventory: boolean;
  id: string;
  name: string;
  slug: string;
  metaTitle?: string | null;
  metaDesc?: string | null;
  description: string | null;
  shortDesc: string | null;
  sku: string;
  price: number | null;
  comparePrice: number | null;
  currency: string;
  tags: string[];
  originCountry?: string | null;
  hsCode?: string | null;
  materials?: string[];
  netWeight?: number | null;
  volumetricWeight?: number | null;
  packageDimensions?: string | null;
  compliance?: Record<string, unknown> | null;
  category: {
    id: string;
    name: string;
    slug: string;
  };
  images: ProductImage[];
  inventory: {
    quantity: number;
    reservedQuantity: number;
    lowStockThreshold: number;
  } | null;
  availableQuantity: number;
  allowOutOfStock: boolean;
  inStock: boolean;
  isLowStock: boolean;
  averageRating: number;
  reviewCount: number;
  reviews: ProductDetailReview[];
};


