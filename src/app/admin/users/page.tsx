/**
 * 用户管理页面
 * 实现用户列表查看、搜索、筛选、编辑、删除功能
 */

'use client';
import { AdminEmptyState } from '@/components/admin/empty-state';
import { CustomerTags } from '@/components/admin/audiences';

import { AuditPanel } from './audit-panel';

import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { LoadingRegion } from '@/components/ui/skeleton';
import { TableRowsSkeleton, UserManagementSkeleton } from '@/components/admin/admin-skeleton';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input, ListSearch } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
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
import { Label } from '@/components/ui/label';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  UserPlus,
  Loader2,
  MoreHorizontal,
  Edit,
  Trash2,
  Eye,
  Users,
  Shield,
  UserCheck,
  SearchX,
} from 'lucide-react';
import { toast } from 'sonner';

// 用户类型定义
interface User {
  id: string;
  email: string;
  name: string;
  avatar: string | null;
  role: 'ADMIN' | 'CUSTOMER' | 'GUEST';
  createdAt: string;
  updatedAt: string;
  profile: {
    firstName: string | null;
    lastName: string | null;
    phone: string | null;
  } | null;
  _count: {
    orders: number;
    addresses: number;
  };
}

// 分页信息类型
interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasMore: boolean;
}

export default function UsersPage() {
  const id = useSearchParams()?.get('id') || '';
  return <UserList key={id} id={id} />;
}

function UserList({ id }: { id: string }) {
  const router = useRouter();
  const [failed, setFailed] = useState(false);
  const [users, setUsers] = useState<User[]>();
  const latestRequest = useRef(0);
  const [loading, setLoading] = useState(true);
  const [pagination, setPagination] = useState<Pagination>({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 0,
    hasMore: false,
  });

  // 筛选和搜索状态
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  function firstPage() {
    setPagination(prev => prev.page === 1 ? prev : { ...prev, page: 1 });
  }

  // 对话框状态
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [showDetailDialog, setShowDetailDialog] = useState(false);
  const [showEditDialog, setShowEditDialog] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [showCreateDialog, setShowCreateDialog] = useState(false);

  // 编辑表单
  const [editForm, setEditForm] = useState({
    name: '',
    role: '' as 'ADMIN' | 'CUSTOMER' | 'GUEST',
  });

  // 创建用户表单
  const [createForm, setCreateForm] = useState({
    email: '',
    name: '',
    password: '',
    role: 'CUSTOMER' as 'ADMIN' | 'CUSTOMER' | 'GUEST',
  });

  // 统计数据
  const [stats, setStats] = useState({
    totalUsers: 0,
    admins: 0,
    customers: 0,
    activeUsers: 0,
  });

  // 加载用户列表
  const fetchUsers = async () => {
    const request = ++latestRequest.current;
    try {
      setLoading(true);
      setFailed(false);

      const params = new URLSearchParams({
        page: pagination.page.toString(),
        limit: pagination.limit.toString(),
      });

      if (id) params.set('id', id);
      if (search) params.append('search', search);
      if (roleFilter !== 'all') params.append('role', roleFilter);
      if (statusFilter !== 'all') params.append('status', statusFilter);

      const response = await fetch(`/api/admin/users?${params}`);
      const data = await response.json();
      if (request !== latestRequest.current) return;

      if (data.success) {
        setUsers(data.data.users);
        setPagination(data.data.pagination);

        // 计算统计数据
        const totalUsers = data.data.pagination.total;
        const admins = data.data.users.filter((u: User) => u.role === 'ADMIN').length;
        const customers = data.data.users.filter((u: User) => u.role === 'CUSTOMER').length;

        setStats({
          totalUsers,
          admins,
          customers,
          activeUsers: totalUsers,
        });
      } else {
        setUsers([]);
        setFailed(true);
      }
    } catch (error) {
      if (request !== latestRequest.current) return;
      setUsers([]);
      console.error('Failed to fetch users:', error);
      setFailed(true);
    } finally {
      if (request === latestRequest.current) setLoading(false);
    }
  };

  // 初始加载和搜索/筛选变化时重新加载
  useEffect(() => {
    fetchUsers();
  }, [pagination.page, search, roleFilter, statusFilter]);

  // 查看用户详情
  const handleViewUser = async (user: User) => {
    setSelectedUser(user);
    setShowDetailDialog(true);
  };

  // 编辑用户
  const handleEditUser = (user: User) => {
    setSelectedUser(user);
    setEditForm({
      name: user.name,
      role: user.role,
    });
    setShowEditDialog(true);
  };

  // 提交编辑
  const handleSubmitEdit = async () => {
    if (!selectedUser) return;

    try {
      const response = await fetch(`/api/admin/users/${selectedUser.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editForm),
      });

      const data = await response.json();

      if (data.success) {
        toast.success('用户信息更新成功');
        setShowEditDialog(false);
        fetchUsers();
      } else {
        toast.error(data.error || '更新失败');
      }
    } catch (error) {
      console.error('Failed to update user:', error);
      toast.error('更新失败');
    }
  };

  // 删除用户
  const handleDeleteUser = (user: User) => {
    setSelectedUser(user);
    setShowDeleteDialog(true);
  };

  // 确认删除
  const handleConfirmDelete = async () => {
    if (!selectedUser) return;

    try {
      const response = await fetch(`/api/admin/users/${selectedUser.id}`, {
        method: 'DELETE',
      });

      const data = await response.json();

      if (data.success) {
        toast.success('用户删除成功');
        setShowDeleteDialog(false);
        fetchUsers();
      } else {
        toast.error(data.error || '删除失败');
      }
    } catch (error) {
      console.error('Failed to delete user:', error);
      toast.error('删除失败');
    }
  };

  // 创建用户
  const handleCreateUser = async () => {
    if (!createForm.email || !createForm.name || !createForm.password) {
      toast.error('请填写所有必填字段');
      return;
    }

    try {
      const response = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(createForm),
      });

      const data = await response.json();

      if (data.success) {
        toast.success('用户创建成功');
        setShowCreateDialog(false);
        setCreateForm({
          email: '',
          name: '',
          password: '',
          role: 'CUSTOMER',
        });
        fetchUsers();
      } else {
        toast.error(data.error || '创建失败');
      }
    } catch (error) {
      console.error('Failed to create user:', error);
      toast.error('创建失败');
    }
  };

  // 角色徽章样式
  const getRoleBadge = (role: string) => {
    switch (role) {
      case 'ADMIN':
        return <Badge variant="destructive">管理员</Badge>;
      case 'CUSTOMER':
        return <Badge variant="default">客户</Badge>;
      case 'GUEST':
        return <Badge variant="secondary">访客</Badge>;
      default:
        return <Badge>{role}</Badge>;
    }
  };

  // 格式化日期
  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
  };

  return (
    <>
      {!users ? (
        <UserManagementSkeleton />
      ) : (
        <>
          <div className="space-y-6">
            {/* 页面标题 */}
            <div>
              <h1 className="text-3xl font-bold text-gray-900">用户管理</h1>
              <p className="text-gray-600 mt-1">管理所有用户账户</p>
            </div>

            <AuditPanel />

            {/* 统计卡片 */}
            <div className="grid gap-4 md:grid-cols-4">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <CardTitle className="text-sm font-medium">总用户数</CardTitle>
                  <Users className="h-4 w-4 text-gray-500" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{failed ? '—' : stats.totalUsers}</div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <CardTitle className="text-sm font-medium">管理员</CardTitle>
                  <Shield className="h-4 w-4 text-red-500" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{failed ? '—' : stats.admins}</div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <CardTitle className="text-sm font-medium">客户</CardTitle>
                  <UserCheck className="h-4 w-4 text-blue-500" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{failed ? '—' : stats.customers}</div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <CardTitle className="text-sm font-medium">活跃用户</CardTitle>
                  <Users className="h-4 w-4 text-green-500" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{failed ? '—' : stats.activeUsers}</div>
                </CardContent>
              </Card>
            </div>

            {/* 用户列表 */}
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <CardTitle>用户列表</CardTitle>
                    <CardDescription>查看和管理所有注册用户</CardDescription>
                  </div>
                  <Button onClick={() => setShowCreateDialog(true)}>
                    <UserPlus className="mr-2 h-4 w-4" />
                    添加用户
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {/* 搜索和筛选 */}
                <div className="mb-6 flex flex-wrap items-center gap-3">
                  <ListSearch
                    placeholder="搜索用户（邮箱、姓名）"
                    value={search}
                    onChange={e => { firstPage(); setSearch(e.target.value); }}
                  />
                  <Select value={roleFilter} onValueChange={value => { firstPage(); setRoleFilter(value); }}>
                    <SelectTrigger aria-label="角色筛选" className="max-w-40 flex-[1_1_7rem]">
                      <SelectValue placeholder="角色筛选" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">所有角色</SelectItem>
                      <SelectItem value="ADMIN">管理员</SelectItem>
                      <SelectItem value="CUSTOMER">客户</SelectItem>
                      <SelectItem value="GUEST">访客</SelectItem>
                    </SelectContent>
                  </Select>
                  <Select value={statusFilter} onValueChange={value => { firstPage(); setStatusFilter(value); }}>
                    <SelectTrigger aria-label="状态筛选" className="max-w-40 flex-[1_1_7rem]">
                      <SelectValue placeholder="状态筛选" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">所有状态</SelectItem>
                      <SelectItem value="active">活跃</SelectItem>
                      <SelectItem value="inactive">不活跃</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* 用户表格 */}
                {loading ? (
                  <LoadingRegion>
                    <TableRowsSkeleton cols={5} />
                  </LoadingRegion>
                ) : failed ? (
                  <AdminEmptyState
                    error
                    title="用户列表加载失败"
                    description="请重新获取用户和统计数据。"
                    action={{ label: '重试', onClick: fetchUsers }}
                  />
                ) : users.length === 0 ? (
                  id || search || roleFilter !== 'all' || statusFilter !== 'all' || pagination.page > 1 ? (
                    <AdminEmptyState
                      icon={SearchX}
                      title="没有符合条件的用户"
                      description={
                        id
                          ? '当前链接限定了用户范围。'
                          : '试试其他邮箱、姓名、角色或状态。'
                      }
                      action={{
                        label: '清空筛选',
                        onClick: () => {
                          if (id) return router.push('/admin/users');
                          setSearch('');
                          setRoleFilter('all');
                          setStatusFilter('all');
                          firstPage();
                        },
                      }}
                    />
                  ) : (
                    <AdminEmptyState
                      icon={Users}
                      title="暂无用户"
                      description="新注册和手动创建的账户会显示在这里。"
                      action={{
                        label: '创建首个用户',
                        onClick: () => setShowCreateDialog(true),
                      }}
                    />
                  )
                ) : (
                  <>
                    <div className="rounded-md border">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>用户</TableHead>
                            <TableHead>角色</TableHead>
                            <TableHead>订单数</TableHead>
                            <TableHead>注册时间</TableHead>
                            <TableHead className="text-right">操作</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {users.map((user) => (
                            <TableRow key={user.id}>
                              <TableCell>
                                <div className="flex items-center gap-3">
                                  <Avatar className="h-10 w-10">
                                    <AvatarImage src={user.avatar || ''} />
                                    <AvatarFallback>
                                      {user.name?.charAt(0).toUpperCase() || 'U'}
                                    </AvatarFallback>
                                  </Avatar>
                                  <div>
                                    <div className="font-medium">{user.name}</div>
                                    <div className="text-sm text-gray-500">{user.email}</div>
                                  </div>
                                </div>
                              </TableCell>
                              <TableCell>{getRoleBadge(user.role)}</TableCell>
                              <TableCell>
                                <Badge variant="outline">{user._count.orders}</Badge>
                              </TableCell>
                              <TableCell>{formatDate(user.createdAt)}</TableCell>
                              <TableCell className="text-right">
                                <div className="flex justify-end gap-2">
                                  {user.role === 'CUSTOMER' && <CustomerTags userId={user.id} email={user.email} />}
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => handleViewUser(user)}
                                  >
                                    <Eye className="h-4 w-4" />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => handleEditUser(user)}
                                  >
                                    <Edit className="h-4 w-4" />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => handleDeleteUser(user)}
                                  >
                                    <Trash2 className="h-4 w-4 text-red-500" />
                                  </Button>
                                </div>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>

                    {/* 分页 */}
                    <div className="mt-4 flex items-center justify-between">
                      <div className="text-sm text-gray-500">
                        显示 {(pagination.page - 1) * pagination.limit + 1} 到{' '}
                        {Math.min(
                          pagination.page * pagination.limit,
                          pagination.total,
                        )}{' '}
                        条，共 {pagination.total} 条
                      </div>
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            setPagination({
                              ...pagination,
                              page: pagination.page - 1,
                            })
                          }
                          disabled={pagination.page === 1}
                        >
                          上一页
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            setPagination({
                              ...pagination,
                              page: pagination.page + 1,
                            })
                          }
                          disabled={!pagination.hasMore}
                        >
                          下一页
                        </Button>
                      </div>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          </div>

          {/* 用户详情对话框 */}
          <Dialog open={showDetailDialog} onOpenChange={setShowDetailDialog}>
            <DialogContent className="max-w-2xl">
              <DialogHeader>
                <DialogTitle>用户详情</DialogTitle>
              </DialogHeader>
              {selectedUser && (
                <div className="space-y-4">
                  <div className="flex items-center gap-4">
                    <Avatar className="h-16 w-16">
                      <AvatarImage src={selectedUser.avatar || ''} />
                      <AvatarFallback>
                        {selectedUser.name?.charAt(0).toUpperCase() || 'U'}
                      </AvatarFallback>
                    </Avatar>
                    <div>
                      <h3 className="text-lg font-semibold">{selectedUser.name}</h3>
                      <p className="text-sm text-gray-500">{selectedUser.email}</p>
                      {getRoleBadge(selectedUser.role)}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label className="text-gray-500">用户ID</Label>
                      <p className="font-mono text-sm">{selectedUser.id}</p>
                    </div>
                    <div>
                      <Label className="text-gray-500">手机号</Label>
                      <p>{selectedUser.profile?.phone || '未设置'}</p>
                    </div>
                    <div>
                      <Label className="text-gray-500">订单数</Label>
                      <p>{selectedUser._count.orders}</p>
                    </div>
                    <div>
                      <Label className="text-gray-500">地址数</Label>
                      <p>{selectedUser._count.addresses}</p>
                    </div>
                    <div>
                      <Label className="text-gray-500">注册时间</Label>
                      <p>{formatDate(selectedUser.createdAt)}</p>
                    </div>
                    <div>
                      <Label className="text-gray-500">最后更新</Label>
                      <p>{formatDate(selectedUser.updatedAt)}</p>
                    </div>
                  </div>
                </div>
              )}
            </DialogContent>
          </Dialog>

          {/* 编辑用户对话框 */}
          <Dialog open={showEditDialog} onOpenChange={setShowEditDialog}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>编辑用户</DialogTitle>
                <DialogDescription>修改用户的基本信息</DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div>
                  <Label htmlFor="edit-name">姓名</Label>
                  <Input
                    id="edit-name"
                    value={editForm.name}
                    onChange={(e) =>
                      setEditForm({ ...editForm, name: e.target.value })
                    }
                  />
                </div>
                <div>
                  <Label htmlFor="edit-role">角色</Label>
                  <Select
                    value={editForm.role}
                    onValueChange={(value: 'ADMIN' | 'CUSTOMER' | 'GUEST') =>
                      setEditForm({ ...editForm, role: value })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ADMIN">管理员</SelectItem>
                      <SelectItem value="CUSTOMER">客户</SelectItem>
                      <SelectItem value="GUEST">访客</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setShowEditDialog(false)}>
                  取消
                </Button>
                <Button onClick={handleSubmitEdit}>保存更改</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          {/* 删除确认对话框 */}
          <Dialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>确认删除</DialogTitle>
                <DialogDescription>
                  您确定要删除用户 <strong>{selectedUser?.name}</strong> 吗？此操作不可恢复。
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button variant="outline" onClick={() => setShowDeleteDialog(false)}>
                  取消
                </Button>
                <Button variant="destructive" onClick={handleConfirmDelete}>
                  确认删除
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          {/* 创建用户对话框 */}
          <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>添加新用户</DialogTitle>
                <DialogDescription>创建一个新的用户账户</DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div>
                  <Label htmlFor="create-email">邮箱 *</Label>
                  <Input
                    id="create-email"
                    type="email"
                    value={createForm.email}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, email: e.target.value })
                    }
                    placeholder="user@example.com"
                  />
                </div>
                <div>
                  <Label htmlFor="create-name">姓名 *</Label>
                  <Input
                    id="create-name"
                    value={createForm.name}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, name: e.target.value })
                    }
                    placeholder="张三"
                  />
                </div>
                <div>
                  <Label htmlFor="create-password">密码 *</Label>
                  <Input
                    id="create-password"
                    type="password"
                    value={createForm.password}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, password: e.target.value })
                    }
                    placeholder="至少6位"
                  />
                </div>
                <div>
                  <Label htmlFor="create-role">角色</Label>
                  <Select
                    value={createForm.role}
                    onValueChange={(value: 'ADMIN' | 'CUSTOMER' | 'GUEST') =>
                      setCreateForm({ ...createForm, role: value })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ADMIN">管理员</SelectItem>
                      <SelectItem value="CUSTOMER">客户</SelectItem>
                      <SelectItem value="GUEST">访客</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setShowCreateDialog(false)}>
                  取消
                </Button>
                <Button onClick={handleCreateUser}>创建用户</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </>
      )}
    </>
  );
}
