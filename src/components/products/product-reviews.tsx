/**
 * 商品评价组件
 * 展示评价列表、统计信息、发表评价表单
 */

'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useStaticTranslations } from '@/hooks/use-i18n';
import { useSession } from 'next-auth/react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Star,
  StarOff,
  Loader2,
  Trash2,
  CheckCircle,
  MessageSquare,
} from 'lucide-react';
import { toast } from 'sonner';
import Image from 'next/image';
import { LoadingRegion, Skeleton } from '@/components/ui/skeleton';

// 评价类型定义
interface Review {
  id: string;
  rating: number;
  title: string | null;
  content: string | null;
  images: string[];
  isVerified: boolean;
  createdAt: string;
  user: {
    id: string;
    name: string;
    avatar: string | null;
  };
}

interface Statistics {
  averageRating: number;
  totalReviews: number;
  ratingDistribution: {
    [key: number]: number;
  };
}

interface ProductReviewsProps {
  productId: string;
}

export function ProductReviews({ productId }: ProductReviewsProps) {
  const { t, locale } = useStaticTranslations('product');
  const router = useRouter();
  const [revision, setRevision] = useState(0);
  const { data: session } = useSession();
  const [reviews, setReviews] = useState<Review[]>([]);
  const [statistics, setStatistics] = useState<Statistics | null>(null);
  const [loading, setLoading] = useState(true);
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // 筛选和分页
  const [ratingFilter, setRatingFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<string>('createdAt');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  // 评价表单
  const [reviewForm, setReviewForm] = useState({
    rating: 5,
    title: '',
    content: '',
  });

  // 加载评价列表
  const fetchReviews = async (signal: AbortSignal) => {
    try {
      setLoading(true);

      const params = new URLSearchParams({
        page: page.toString(),
        limit: '10',
        sortBy,
      });

      if (ratingFilter !== 'all') {
        params.append('rating', ratingFilter);
      }

      const response = await fetch(
        `/api/products/${productId}/reviews?${params}`, { signal },
      );
      const data = await response.json();

      if (signal.aborted) return;
      if (data.success) {
        setReviews(data.data.reviews);
        setStatistics(data.data.statistics);
        setTotalPages(data.data.pagination.totalPages);
      } else {
        toast.error(t('feedback.loadFailed'));
      }
    } catch (error) {
      if (signal.aborted) return;
      console.error('Failed to fetch reviews:', error);
      toast.error(t('feedback.loadFailed'));
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    fetchReviews(controller.signal);
    return () => controller.abort();
  }, [productId, ratingFilter, sortBy, page, revision]);

  const refresh = () => {
    setPage(1);
    setRatingFilter('all');
    setSortBy('createdAt');
    setRevision(r => r + 1);
    router.refresh();
  };

  // 提交评价
  const handleSubmitReview = async () => {
    if (!session) {
      toast.error(t('feedback.signIn'));
      return;
    }

    if (reviewForm.rating === 0) {
      toast.error(t('feedback.chooseRating'));
      return;
    }

    try {
      setSubmitting(true);

      const response = await fetch(`/api/products/${productId}/reviews`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rating: reviewForm.rating,
          title: reviewForm.title.trim() || undefined,
          content: reviewForm.content.trim() || undefined,
        }),
      });

      const data = await response.json();

      if (data.success) {
        toast.success(t('feedback.sent'));
        setShowReviewForm(false);
        setReviewForm({ rating: 5, title: '', content: '' });
        refresh();
      } else {
        toast.error(t('feedback.submitFailed'));
      }
    } catch (error) {
      console.error('Failed to submit review:', error);
      toast.error(t('feedback.submitFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  // 删除评价
  const handleDeleteReview = async (reviewId: string) => {
    if (!confirm(t('feedback.deletePrompt'))) return;

    try {
      const response = await fetch(`/api/reviews/${reviewId}`, {
        method: 'DELETE',
      });

      const data = await response.json();

      if (data.success) {
        toast.success(t('feedback.deleted'));
        refresh();
      } else {
        toast.error(t('feedback.deleteFailed'));
      }
    } catch (error) {
      console.error('Failed to delete review:', error);
      toast.error(t('feedback.deleteFailed'));
    }
  };

  // 渲染星星
  const renderStars = (
    rating: number,
    interactive = false,
    size = 'default',
  ) => {
    const sizeClass = size === 'large' ? 'h-6 w-6' : 'h-4 w-4';
    return (
      <div className="flex gap-1">
        {[1, 2, 3, 4, 5].map(star => (
          <button
            key={star}
            aria-label={t('feedback.stars', { count: star })}
            aria-pressed={interactive ? star === rating : undefined}
            type="button"
            onClick={() =>
              interactive && setReviewForm({ ...reviewForm, rating: star })
            }
            disabled={!interactive}
            className={interactive ? 'cursor-pointer' : 'cursor-default'}
          >
            {star <= rating ? (
              <Star
                className={`${sizeClass} fill-yellow-400 text-yellow-400`}
              />
            ) : (
              <StarOff className={`${sizeClass} text-gray-300`} />
            )}
          </button>
        ))}
      </div>
    );
  };

  // 格式化日期
  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString(locale, {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  };

  return (
    <div className="space-y-6">
      {/* 评分统计 */}
      {statistics && (
        <Card>
          <CardHeader>
            <CardTitle>{t('feedback.heading')}</CardTitle>
            <CardDescription>
              {t('feedback.count', { count: statistics.totalReviews })}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-6 md:grid-cols-2">
              {/* 平均分 */}
              <div className="flex items-center gap-6">
                <div className="text-center">
                  <div className="text-5xl font-bold">
                    {statistics.averageRating}
                  </div>
                  <div className="mt-2">
                    {renderStars(Math.round(statistics.averageRating))}
                  </div>
                  <div className="mt-1 text-sm text-gray-500">
                    {t('feedback.basedOn', { count: statistics.totalReviews })}
                  </div>
                </div>
              </div>

              {/* 评分分布 */}
              <div className="space-y-2">
                {[5, 4, 3, 2, 1].map(rating => {
                  const count = statistics.ratingDistribution[rating] || 0;
                  const percentage =
                    statistics.totalReviews > 0
                      ? (count / statistics.totalReviews) * 100
                      : 0;

                  return (
                    <div key={rating} className="flex items-center gap-2">
                      <div className="w-12 text-sm">{t('feedback.stars', { count: rating })}</div>
                      <Progress value={percentage} className="flex-1" />
                      <div className="w-12 text-sm text-gray-500">{count}</div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 发表评价按钮 */}
            <div className="mt-6">
              <Button
                onClick={() => setShowReviewForm(true)}
                disabled={!session}
                className="w-full md:w-auto"
              >
                <MessageSquare className="mr-2 h-4 w-4" />
                {session ? t('feedback.write') : t('feedback.login')}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* 筛选和排序 */}
      <div className="flex gap-4">
        <Select value={ratingFilter} onValueChange={value => { setRatingFilter(value); setPage(1); }}>
          <SelectTrigger aria-label={t('feedback.filter')} className="w-[150px]">
            <SelectValue placeholder={t('feedback.filter')} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('feedback.all')}</SelectItem>
            <SelectItem value="5">{t('feedback.stars', { count: 5 })}</SelectItem>
            <SelectItem value="4">{t('feedback.stars', { count: 4 })}</SelectItem>
            <SelectItem value="3">{t('feedback.stars', { count: 3 })}</SelectItem>
            <SelectItem value="2">{t('feedback.stars', { count: 2 })}</SelectItem>
            <SelectItem value="1">{t('feedback.stars', { count: 1 })}</SelectItem>
          </SelectContent>
        </Select>

        <Select value={sortBy} onValueChange={value => { setSortBy(value); setPage(1); }}>
          <SelectTrigger aria-label={t('feedback.sort')} className="w-[150px]">
            <SelectValue placeholder={t('feedback.sort')} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="createdAt">{t('feedback.latest')}</SelectItem>
            <SelectItem value="rating">{t('feedback.rating')}</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* 评价列表 */}
      {loading ? (
        <LoadingRegion className="space-y-4">
          {[0, 1].map(i => (
            <Card key={i} className="space-y-4 p-6">
              <div className="flex items-start gap-4">
                <Skeleton className="size-10 shrink-0 rounded-full" />
                <div className="min-w-0 flex-1 space-y-2">
                  <Skeleton className="h-5 w-32" /><Skeleton className="h-4 w-24" />
                </div>
              </div>
              <Skeleton className="h-4 w-11/12" /><Skeleton className="h-4 w-3/5" />
            </Card>
          ))}
        </LoadingRegion>
      ) : reviews.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-gray-500">
            <MessageSquare className="mx-auto h-12 w-12 text-gray-400" />
            <p className="mt-4">{ratingFilter === 'all' ? t('noReviewsYet') : t('feedback.none')}</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {reviews.map(review => (
            <Card key={review.id}>
              <CardContent className="pt-6">
                <div className="flex items-start justify-between">
                  <div className="flex items-start gap-4">
                    <Avatar className="h-10 w-10">
                      <AvatarImage src={review.user.avatar || ''} />
                      <AvatarFallback>
                        {review.user.name?.charAt(0).toUpperCase() || 'U'}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-medium">{review.user.name}</span>
                        {review.isVerified && (
                          <Badge variant="secondary" className="text-xs">
                            <CheckCircle className="mr-1 h-3 w-3" />
                            {t('feedback.buyer')}
                          </Badge>
                        )}
                      </div>
                      <div className="mt-1 flex items-center gap-2">
                        {renderStars(review.rating)}
                        <span className="text-sm text-gray-500">
                          {formatDate(review.createdAt)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* 操作按钮 */}
                  {session?.user?.email &&
                    review.user.id === session.user.id && (
                      <div className="flex gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDeleteReview(review.id)}
                        >
                          <Trash2 className="h-4 w-4 text-red-500" />
                        </Button>
                      </div>
                    )}
                </div>

                {/* 评价内容 */}
                <div className="mt-4">
                  {review.title && (
                    <h4 className="font-medium">{review.title}</h4>
                  )}
                  {review.content && (
                    <p className="mt-2 text-gray-700">{review.content}</p>
                  )}
                </div>

                {/* 评价图片 */}
                {review.images.length > 0 && (
                  <div className="mt-4 flex gap-2">
                    {review.images.map((image, index) => (
                      <div
                        key={index}
                        className="h-20 w-20 overflow-hidden rounded-md border"
                      >
                        <Image
                          src={image}
                          alt={t('feedback.image', { index: index + 1 })}
                          width={80}
                          height={80}
                          className="h-full w-full object-cover"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* 分页 */}
      {totalPages > 1 && (
        <div className="flex justify-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage(page - 1)}
            disabled={page === 1}
          >
            {t('feedback.previous')}
          </Button>
          <div className="flex items-center gap-2">
            <span className="text-sm text-gray-500">
              {t('feedback.page', { page, total: totalPages })}
            </span>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage(page + 1)}
            disabled={page >= totalPages}
          >
            {t('feedback.next')}
          </Button>
        </div>
      )}

      {/* 发表评价对话框 */}
      <Dialog open={showReviewForm} onOpenChange={setShowReviewForm}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('feedback.write')}</DialogTitle>
            <DialogDescription>{t('feedback.intro')}</DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div>
              <Label>{t('feedback.rating')} *</Label>
              <div className="mt-2">
                {renderStars(reviewForm.rating, true, 'large')}
              </div>
            </div>

            <div>
              <Label htmlFor="review-title">{t('feedback.title')}</Label>
              <Input
                id="review-title"
                placeholder={t('feedback.summary')}
                value={reviewForm.title}
                onChange={e =>
                  setReviewForm({ ...reviewForm, title: e.target.value })
                }
                maxLength={200}
              />
            </div>

            <div>
              <Label htmlFor="review-content">{t('feedback.body')}</Label>
              <Textarea
                id="review-content"
                placeholder={t('feedback.experience')}
                value={reviewForm.content}
                onChange={e =>
                  setReviewForm({ ...reviewForm, content: e.target.value })
                }
                rows={5}
                maxLength={2000}
              />
              <p className="mt-1 text-xs text-gray-500">
                {reviewForm.content.length} / 2000
              </p>
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowReviewForm(false)}
              disabled={submitting}
            >
              {t('feedback.cancel')}
            </Button>
            <Button onClick={handleSubmitReview} disabled={submitting}>
              {submitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  {t('feedback.sending')}
                </>
              ) : (
                t('feedback.write')
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
