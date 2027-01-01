/**
 * 页脚配置页面
 * 管理网站页脚的所有配置（区块、链接、联系信息、社交媒体）
 */

'use client';
import { useAdminRemoval } from '@/components/admin/removal';
import { usePageRead } from '@/components/admin/page-refresh';
import { AdminReadError } from '@/components/admin/read-error';

import { MerchTranslations } from '../translations/resource-translations';
import { StorePageEditor } from './store-page-editor';
import { ServiceEditor, VerifyContact } from './service-editor';
import { useState, useEffect } from 'react';
import { Plus, Edit, Trash2, Save, X, ChevronDown, ChevronUp, ExternalLink } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { LoadingRegion, Skeleton } from '@/components/ui/skeleton';
import { FooterConfigSkeleton } from '@/components/admin/admin-skeleton';

// 类型定义
interface FooterLink {
  id: string;
  sectionId: string;
  name: string;
  nameEn?: string;
  nameZh?: string;
  href: string;
  sortOrder: number;
  isActive: boolean;
  openInNew: boolean;
}

interface FooterSection {
  id: string;
  key: string;
  title: string;
  titleEn?: string;
  titleZh?: string;
  sortOrder: number;
  isActive: boolean;
  links: FooterLink[];
}

interface FooterContact {
  updatedAt?: string;
  id?: string;
  type: string;
  label: string;
  labelEn?: string;
  labelZh?: string;
  value: string;
  icon?: string;
  sortOrder: number;
  isActive: boolean;
}

interface FooterSocial {
  id?: string;
  name: string;
  icon: string;
  href: string;
  color?: string;
  sortOrder: number;
  isActive: boolean;
}

export default function FooterConfigPage() {
  const [sections, setSections] = useState<FooterSection[]>([]);
  const [blockers, setBlockers] = useState<string[] | null>(null);
  const [contacts, setContacts] = useState<FooterContact[]>([]);
  const [socials, setSocials] = useState<FooterSocial[]>([]);
  const [phase, setPhase] = useState<'initial' | 'refreshing' | 'ready'>('initial');
  const [activeTab, setActiveTab] = useState('sections'); // sections, contacts, socials
  
  // 对话框状态
  const [sectionDialogOpen, setSectionDialogOpen] = useState(false);
  const [linkDialogOpen, setLinkDialogOpen] = useState(false);
  const [contactDialogOpen, setContactDialogOpen] = useState(false);
  const [socialDialogOpen, setSocialDialogOpen] = useState(false);
  const [currentSection, setCurrentSection] = useState<FooterSection | null>(null);
  const [currentLink, setCurrentLink] = useState<Partial<FooterLink>>({});
  const [currentContact, setCurrentContact] = useState<Partial<FooterContact> | null>(null);
  const [currentSocial, setCurrentSocial] = useState<Partial<FooterSocial> | null>(null);
  const [expandedSections, setExpandedSections] = useState<Set<string>>(new Set());

  // 加载数据
  const track = usePageRead();
  useEffect(() => {
    const controller = new AbortController();
    track(loadData(undefined, controller.signal));
    return () => controller.abort();
  }, [track]);

  async function refreshReview() {
    try {
      const response = await fetch('/api/admin/footer-contacts', { cache: 'no-store' });
      setBlockers(response.ok ? (await response.json()).blockers : null);
    } catch { setBlockers(null); }
  }

  type FooterList = 'sections' | 'contacts' | 'socials';
  const [failed, setFailed] = useState<FooterList[]>([]);
  const loadData = async (only?: FooterList, signal?: AbortSignal) => {
    setPhase(current => current === 'initial' ? current : 'refreshing');
    const lists: FooterList[] = only ? [only] : ['sections', 'contacts', 'socials'];
    if (lists.includes('contacts')) setBlockers(null);
    const results = await Promise.allSettled(lists.map(async key => {
      const response = await fetch(`/api/admin/footer-${key}`, { signal });
      if (!response.ok) throw Error();
      const data = await response.json();
      if (signal?.aborted) return;
      const rows = data[key] ?? data.data;
      if (data.success === false || !Array.isArray(rows)) throw Error();
      if (key === 'sections') setSections(rows);
      if (key === 'socials') setSocials(rows);
      if (key === 'contacts') {
        setContacts(rows);
        setBlockers(data.blockers ?? null);
      }
    }));
    if (signal?.aborted) return;
    setFailed(previous => [
      ...previous.filter(key => !lists.includes(key)),
      ...lists.filter((_, i) => results[i].status === 'rejected'),
    ]);
    setPhase('ready');
  };

  const sectionRemoval = useAdminRemoval(sections.map(row => row.id), {
    name: '页脚区块', scope: activeTab, disabled: phase !== 'ready',
    note: '区块下的全部链接也会一并删除，包括折叠的链接。',
    endpoint: '/api/admin/footer-sections/',
    onRemoved: () => loadData('sections'),
  });
  const linkRemoval = useAdminRemoval(sections.flatMap(section =>
    expandedSections.has(section.id) ? section.links.map(link => link.id) : []), {
    name: '已展开链接', scope: activeTab, disabled: phase !== 'ready',
    endpoint: '/api/admin/footer-links/',
    onRemoved: () => loadData('sections'),
  });
  const contactRemoval = useAdminRemoval(contacts.flatMap(row => row.id ? [row.id] : []), {
    name: '联系方式', scope: activeTab, disabled: phase !== 'ready',
    endpoint: '/api/admin/footer-contacts/',
    onRemoved: () => loadData('contacts'),
  });
  const socialRemoval = useAdminRemoval(socials.flatMap(row => row.id ? [row.id] : []), {
    name: '社交媒体', scope: activeTab, disabled: phase !== 'ready',
    endpoint: '/api/admin/footer-socials/',
    onRemoved: () => loadData('socials'),
  });

  // 切换区块展开/折叠
  const toggleSection = (sectionId: string) => {
    const newExpanded = new Set(expandedSections);
    if (newExpanded.has(sectionId)) {
      newExpanded.delete(sectionId);
    } else {
      newExpanded.add(sectionId);
    }
    setExpandedSections(newExpanded);
  };

  // 创建/更新区块
  const handleSaveSection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentSection) return;

    try {
      const url = currentSection.id
        ? `/api/admin/footer-sections/${currentSection.id}`
        : '/api/admin/footer-sections';
      
      const method = currentSection.id ? 'PUT' : 'POST';
      
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(currentSection),
      });

      if (response.ok) {
        toast.success(currentSection.id ? '区块更新成功' : '区块创建成功');
        setSectionDialogOpen(false);
        setCurrentSection(null);
        loadData();
      } else {
        const error = await response.json();
        toast.error(error.error || '操作失败');
      }
    } catch (error) {
      console.error('保存区块失败:', error);
      toast.error('保存区块失败');
    }
  };

  // 创建/更新链接
  const handleSaveLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentLink.sectionId) return;

    try {
      const url = currentLink.id
        ? `/api/admin/footer-links/${currentLink.id}`
        : '/api/admin/footer-links';
      
      const method = currentLink.id ? 'PUT' : 'POST';
      
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(currentLink),
      });

      if (response.ok) {
        toast.success(currentLink.id ? '链接更新成功' : '链接创建成功');
        setLinkDialogOpen(false);
        setCurrentLink({});
        loadData();
      } else {
        const error = await response.json();
        toast.error(error.error || '操作失败');
      }
    } catch (error) {
      console.error('保存链接失败:', error);
      toast.error('保存链接失败');
    }
  };

  // 删除区块
  const handleDeleteSection = async (id: string) => {
    if (!confirm('确定要删除此区块吗？这将同时删除该区块下的所有链接。')) return;

    try {
      const response = await fetch(`/api/admin/footer-sections/${id}`, {
        method: 'DELETE',
      });

      if (response.ok) {
        toast.success('区块删除成功');
        loadData();
      } else {
        const error = await response.json();
        toast.error(error.error || '删除失败');
      }
    } catch (error) {
      console.error('删除区块失败:', error);
      toast.error('删除区块失败');
    }
  };

  // 删除链接
  const handleDeleteLink = async (id: string) => {
    if (!confirm('确定要删除此链接吗？')) return;

    try {
      const response = await fetch(`/api/admin/footer-links/${id}`, {
        method: 'DELETE',
      });

      if (response.ok) {
        toast.success('链接删除成功');
        loadData();
      } else {
        const error = await response.json();
        toast.error(error.error || '删除失败');
      }
    } catch (error) {
      console.error('删除链接失败:', error);
      toast.error('删除链接失败');
    }
  };

  // ==================== 联系信息CRUD ====================
  // 保存联系信息
  const handleSaveContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentContact) return;

    try {
      const url = currentContact.id
        ? `/api/admin/footer-contacts/${currentContact.id}`
        : '/api/admin/footer-contacts';
      const method = currentContact.id ? 'PUT' : 'POST';

      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(currentContact),
      });

      if (response.ok) {
        toast.success(currentContact.id ? '联系信息更新成功' : '联系信息创建成功');
        setContactDialogOpen(false);
        setCurrentContact(null);
        loadData();
      } else {
        const error = await response.json();
        toast.error(error.error || '保存失败');
      }
    } catch (error) {
      console.error('保存联系信息失败:', error);
      toast.error('保存联系信息失败');
    }
  };

  // 删除联系信息
  const handleDeleteContact = async (id: string) => {
    if (!confirm('确定要删除此联系信息吗？')) return;

    try {
      const response = await fetch(`/api/admin/footer-contacts/${id}`, {
        method: 'DELETE',
      });

      if (response.ok) {
        toast.success('联系信息删除成功');
        loadData();
      } else {
        const error = await response.json();
        toast.error(error.error || '删除失败');
      }
    } catch (error) {
      console.error('删除联系信息失败:', error);
      toast.error('删除联系信息失败');
    }
  };

  // ==================== 社交媒体CRUD ====================
  // 保存社交媒体
  const handleSaveSocial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentSocial) return;

    try {
      const url = currentSocial.id
        ? `/api/admin/footer-socials/${currentSocial.id}`
        : '/api/admin/footer-socials';
      const method = currentSocial.id ? 'PUT' : 'POST';

      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(currentSocial),
      });

      if (response.ok) {
        toast.success(currentSocial.id ? '社交媒体更新成功' : '社交媒体创建成功');
        setSocialDialogOpen(false);
        setCurrentSocial(null);
        loadData();
      } else {
        const error = await response.json();
        toast.error(error.error || '保存失败');
      }
    } catch (error) {
      console.error('保存社交媒体失败:', error);
      toast.error('保存社交媒体失败');
    }
  };

  // 删除社交媒体
  const handleDeleteSocial = async (id: string) => {
    if (!confirm('确定要删除此社交媒体吗？')) return;

    try {
      const response = await fetch(`/api/admin/footer-socials/${id}`, {
        method: 'DELETE',
      });

      if (response.ok) {
        toast.success('社交媒体删除成功');
        loadData();
      } else {
        const error = await response.json();
        toast.error(error.error || '删除失败');
      }
    } catch (error) {
      console.error('删除社交媒体失败:', error);
      toast.error('删除社交媒体失败');
    }
  };

  if (phase === 'initial') return <FooterConfigSkeleton />;
  const refreshing = phase === 'refreshing';

  return (
    <>
      <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">页脚配置</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            管理网站底部的区块、链接、联系信息和社交媒体
          </p>
        </div>
        <Button
          disabled={refreshing || failed.includes('sections')}
          onClick={() => {
            setCurrentSection({
              id: '',
              key: '',
              title: '',
              titleEn: '',
              titleZh: '',
              sortOrder: sections.length,
              isActive: true,
              links: [],
            });
            setSectionDialogOpen(true);
          }}
        >
          <Plus className="mr-2 h-4 w-4" />
          添加区块
        </Button>
      </div>

      <section className="rounded-lg border p-4" aria-label="服务资料发布核对">
        <h2 className="font-semibold">服务资料发布核对</h2>
        {refreshing ? <LoadingRegion><Skeleton className="mt-2 h-6 w-3/4" /></LoadingRegion> : !blockers ? <Button onClick={() => loadData('contacts')}>资料读取失败，重新核对</Button> : blockers.length ? (
          <>
            <p className="my-2">发布验收阻断：请核对中英文政策及有效联系方式，联系信息更新后需重新确认。</p>
            <ul className="list-disc pl-6">{blockers.map(reason => <li key={reason}>{reason}</li>)}</ul>
          </>
        ) : <p>必要资料齐全，请按审批记录复核前台内容。</p>}
      </section>

      <ServiceEditor refresh={refreshReview} />
      <StorePageEditor />
      <MerchTranslations group="服务" />

      {/* 标签页导航 */}
      <Tabs value={activeTab} onValueChange={setActiveTab} aria-busy={refreshing} inert={refreshing}>
        <TabsList aria-label="页脚配置" className="grid w-full grid-cols-3">
          <TabsTrigger value="sections">页脚区块</TabsTrigger>
          <TabsTrigger value="contacts">联系信息</TabsTrigger>
          <TabsTrigger value="socials">社交媒体</TabsTrigger>
        </TabsList>

        {/* 页脚区块标签页 */}
        <TabsContent value="sections" className="space-y-4">
          {failed.includes('sections') ? (
            <AdminReadError title={['页脚区块加载失败', 'Could not load footer sections']} retry={() => loadData('sections')} />
          ) : (
          <Card>
            <CardHeader>
              <CardTitle>页脚区块列表</CardTitle>
              <CardDescription>
                管理页脚链接，共 {sections.length} 个区块
              </CardDescription>
            </CardHeader>
            <CardContent>
              {sectionRemoval.bar}
              {linkRemoval.bar}
              {/* 页脚区块列表 */}
              <div className="space-y-4">
                {sections.map((section) => (
                  <div key={section.id} className="rounded-lg border bg-card">
                    {/* 区块头部 */}
                    <div className="flex flex-wrap items-center justify-between gap-2 p-4 border-b">
                      <div className="flex items-center gap-2">
                        {sectionRemoval.box(section.id, section.title)}
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={`展开或收起${section.title}`}
                          onClick={() => toggleSection(section.id)}
                        >
                          {expandedSections.has(section.id) ? (
                            <ChevronUp className="h-4 w-4" />
                          ) : (
                            <ChevronDown className="h-4 w-4" />
                          )}
                        </Button>
                        <div>
                          <div className="flex items-center space-x-2 font-semibold">
                            <span>{section.title}</span>
                            <Badge variant={section.isActive ? 'default' : 'secondary'}>
                              {section.isActive ? '激活' : '禁用'}
                            </Badge>
                            <Badge variant="outline">{section.key}</Badge>
                          </div>
                          <div className="text-sm text-muted-foreground mt-1">
                            {section.links.length} 个链接 | 排序: {section.sortOrder}
                          </div>
                        </div>
                      </div>
                <div className="flex items-center space-x-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setCurrentLink({
                        sectionId: section.id,
                        name: '',
                        nameEn: '',
                        nameZh: '',
                        href: '',
                        sortOrder: section.links.length,
                        isActive: true,
                        openInNew: false,
                      });
                      setLinkDialogOpen(true);
                    }}
                  >
                    <Plus className="mr-1 h-3 w-3" />
                    添加链接
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setCurrentSection(section);
                      setSectionDialogOpen(true);
                    }}
                  >
                    <Edit className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleDeleteSection(section.id)}
                  >
                    <Trash2 className="h-4 w-4 text-red-500" />
                  </Button>
                      </div>
                    </div>
                    
                    {/* 链接列表 */}
                    {expandedSections.has(section.id) && (
                      <div className="p-4">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>名称</TableHead>
                      <TableHead>链接</TableHead>
                      <TableHead>排序</TableHead>
                      <TableHead>状态</TableHead>
                      <TableHead className="text-right">操作</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {section.links.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} className="text-center text-muted-foreground">
                          暂无链接
                        </TableCell>
                      </TableRow>
                    ) : (
                      section.links.map((link) => (
                        <TableRow key={link.id}>
                          <TableCell className="font-medium">
                            {linkRemoval.box(link.id, link.name)} {link.name}
                            {link.openInNew && (
                              <ExternalLink className="ml-1 inline h-3 w-3" />
                            )}
                          </TableCell>
                          <TableCell className="text-sm text-muted-foreground">
                            {link.href}
                          </TableCell>
                          <TableCell>{link.sortOrder}</TableCell>
                          <TableCell>
                            <Badge variant={link.isActive ? 'default' : 'secondary'}>
                              {link.isActive ? '激活' : '禁用'}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex justify-end space-x-2">
                              <Button
                                variant="ghost"
                                size="sm"
                                aria-label={`编辑链接${link.name}`}
                                onClick={() => {
                                  setCurrentLink(link);
                                  setLinkDialogOpen(true);
                                }}
                              >
                                <Edit className="h-3 w-3" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleDeleteLink(link.id)}
                              >
                                <Trash2 className="h-3 w-3 text-red-500" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))
                          )}
                        </TableBody>
                      </Table>
                      </div>
                    )}
                  </div>
                ))}

                {sections.length === 0 && (
                  <div className="py-12 text-center text-muted-foreground">
                    暂无页脚区块，点击上方&ldquo;添加区块&rdquo;按钮开始创建
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
          )}
        </TabsContent>

        {/* 联系信息标签页 */}
        <TabsContent value="contacts" className="space-y-4">
          {failed.includes('contacts') ? (
            <AdminReadError title={['联系信息加载失败', 'Could not load contact details']} retry={() => loadData('contacts')} />
          ) : (
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>联系信息</CardTitle>
                  <CardDescription className="mt-1">
                    管理页脚联系方式（邮箱、电话、地址等），共 {contacts.length} 条
                  </CardDescription>
                </div>
                <Button
                  onClick={() => {
                    setCurrentContact({
                      type: 'email',
                      label: '',
                      value: '',
                      icon: 'Mail',
                      sortOrder: contacts.length,
                      isActive: true,
                    });
                    setContactDialogOpen(true);
                  }}
                >
                  <Plus className="mr-2 h-4 w-4" />
                  添加联系方式
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {contactRemoval.bar}
              {contacts.length === 0 ? (
                <div className="py-12 text-center text-muted-foreground">
                  暂无联系信息，点击上方&ldquo;添加联系方式&rdquo;按钮开始创建
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>类型</TableHead>
                      <TableHead>标签</TableHead>
                      <TableHead>值</TableHead>
                      <TableHead>图标</TableHead>
                      <TableHead>排序</TableHead>
                      <TableHead>激活</TableHead>
                      <TableHead className="text-right">操作</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {contacts.map((contact) => (
                      <TableRow key={contact.id}>
                        <TableCell>
                          {contact.id && contactRemoval.box(contact.id, contact.label)} <Badge variant="outline">{contact.type}</Badge>
                        </TableCell>
                        <TableCell>{contact.label}</TableCell>
                        <TableCell className="max-w-xs truncate">{contact.value}
                          {contact.id && contact.updatedAt && contact.isActive && <VerifyContact id={contact.id} updatedAt={contact.updatedAt} refresh={loadData} />}
                        </TableCell>
                        <TableCell>{contact.icon || '-'}</TableCell>
                        <TableCell>{contact.sortOrder}</TableCell>
                        <TableCell>
                          <Badge variant={contact.isActive ? 'default' : 'secondary'}>
                            {contact.isActive ? '是' : '否'}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end space-x-2">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setCurrentContact(contact);
                                setContactDialogOpen(true);
                              }}
                            >
                              <Edit className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => contact.id && handleDeleteContact(contact.id)}
                            >
                              <Trash2 className="h-4 w-4 text-red-500" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
          )}
        </TabsContent>

        {/* 社交媒体标签页 */}
        <TabsContent value="socials" className="space-y-4">
          {failed.includes('socials') ? (
            <AdminReadError title={['社交链接加载失败', 'Could not load social links']} retry={() => loadData('socials')} />
          ) : (
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>社交媒体链接</CardTitle>
                  <CardDescription className="mt-1">
                    管理页脚社交媒体图标和链接，共 {socials.length} 个
                  </CardDescription>
                </div>
                <Button
                  onClick={() => {
                    setCurrentSocial({
                      name: '',
                      icon: 'Facebook',
                      href: '',
                      color: 'hover:text-blue-600',
                      sortOrder: socials.length,
                      isActive: true,
                    });
                    setSocialDialogOpen(true);
                  }}
                >
                  <Plus className="mr-2 h-4 w-4" />
                  添加社交媒体
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {socialRemoval.bar}
              {socials.length === 0 ? (
                <div className="py-12 text-center text-muted-foreground">
                  暂无社交媒体链接，点击上方&ldquo;添加社交媒体&rdquo;按钮开始创建
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>名称</TableHead>
                      <TableHead>图标</TableHead>
                      <TableHead>链接</TableHead>
                      <TableHead>颜色</TableHead>
                      <TableHead>排序</TableHead>
                      <TableHead>激活</TableHead>
                      <TableHead className="text-right">操作</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {socials.map((social) => (
                      <TableRow key={social.id}>
                        <TableCell className="font-medium">{social.id && socialRemoval.box(social.id, social.name)} {social.name}</TableCell>
                        <TableCell>
                          <Badge variant="outline">{social.icon}</Badge>
                        </TableCell>
                        <TableCell className="max-w-xs truncate">
                          <a
                            href={social.href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-blue-500 hover:underline flex items-center"
                          >
                            {social.href}
                            <ExternalLink className="ml-1 h-3 w-3" />
                          </a>
                        </TableCell>
                        <TableCell>
                          <code className="text-xs bg-muted px-2 py-1 rounded">
                            {social.color || 'default'}
                          </code>
                        </TableCell>
                        <TableCell>{social.sortOrder}</TableCell>
                        <TableCell>
                          <Badge variant={social.isActive ? 'default' : 'secondary'}>
                            {social.isActive ? '是' : '否'}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end space-x-2">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setCurrentSocial(social);
                                setSocialDialogOpen(true);
                              }}
                            >
                              <Edit className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => social.id && handleDeleteSocial(social.id)}
                            >
                              <Trash2 className="h-4 w-4 text-red-500" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
          )}
        </TabsContent>
      </Tabs>

      {/* 区块编辑对话框 */}
      <Dialog open={sectionDialogOpen} onOpenChange={setSectionDialogOpen}>
        <DialogContent className="max-w-2xl">
          <form onSubmit={handleSaveSection}>
            <DialogHeader>
              <DialogTitle>
                {currentSection?.id ? '编辑区块' : '新建区块'}
              </DialogTitle>
            </DialogHeader>
            
            <div className="grid gap-4 py-4">
              <div className="grid gap-2">
                <Label htmlFor="key">区块标识（唯一）</Label>
                <Input
                  id="key"
                  value={currentSection?.key || ''}
                  onChange={(e) => setCurrentSection(prev => 
                    prev ? { ...prev, key: e.target.value } : null
                  )}
                  placeholder="例如: company, customer, account, legal"
                  disabled={!!currentSection?.id}
                  required
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor="title">标题（默认）</Label>
                <Input
                  id="title"
                  value={currentSection?.title || ''}
                  onChange={(e) => setCurrentSection(prev => 
                    prev ? { ...prev, title: e.target.value } : null
                  )}
                  placeholder="例如: 公司信息"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-2">
                  <Label htmlFor="titleEn">英文标题</Label>
                  <Input
                    id="titleEn"
                    value={currentSection?.titleEn || ''}
                    onChange={(e) => setCurrentSection(prev => 
                      prev ? { ...prev, titleEn: e.target.value } : null
                    )}
                    placeholder="例如: Company"
                  />
                </div>

                <div className="grid gap-2">
                  <Label htmlFor="titleZh">中文标题</Label>
                  <Input
                    id="titleZh"
                    value={currentSection?.titleZh || ''}
                    onChange={(e) => setCurrentSection(prev => 
                      prev ? { ...prev, titleZh: e.target.value } : null
                    )}
                    placeholder="例如: 公司"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-2">
                  <Label htmlFor="sortOrder">排序</Label>
                  <Input
                    id="sortOrder"
                    type="number"
                    value={currentSection?.sortOrder || 0}
                    onChange={(e) => setCurrentSection(prev => 
                      prev ? { ...prev, sortOrder: parseInt(e.target.value) } : null
                    )}
                  />
                </div>

                <div className="flex items-center space-x-2 pt-8">
                  <Switch
                    id="isActive"
                    checked={currentSection?.isActive || false}
                    onCheckedChange={(checked) => setCurrentSection(prev => 
                      prev ? { ...prev, isActive: checked } : null
                    )}
                  />
                  <Label htmlFor="isActive">激活此区块</Label>
                </div>
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setSectionDialogOpen(false);
                  setCurrentSection(null);
                }}
              >
                <X className="mr-2 h-4 w-4" />
                取消
              </Button>
              <Button type="submit">
                <Save className="mr-2 h-4 w-4" />
                保存
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 链接编辑对话框 */}
      <Dialog open={linkDialogOpen} onOpenChange={setLinkDialogOpen}>
        <DialogContent className="max-w-2xl">
          <form onSubmit={handleSaveLink}>
            <DialogHeader>
              <DialogTitle>
                {currentLink?.id ? '编辑链接' : '新建链接'}
              </DialogTitle>
            </DialogHeader>
            
            <div className="grid gap-4 py-4">
              <div className="grid gap-2">
                <Label htmlFor="name">链接名称（默认）</Label>
                <Input
                  id="name"
                  value={currentLink?.name || ''}
                  onChange={(e) => setCurrentLink(prev => 
                    ({ ...prev, name: e.target.value })
                  )}
                  placeholder="例如: 关于我们"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-2">
                  <Label htmlFor="nameEn">英文名称</Label>
                  <Input
                    id="nameEn"
                    value={currentLink?.nameEn || ''}
                    onChange={(e) => setCurrentLink(prev => 
                      ({ ...prev, nameEn: e.target.value })
                    )}
                    placeholder="例如: About Us"
                  />
                </div>

                <div className="grid gap-2">
                  <Label htmlFor="nameZh">中文名称</Label>
                  <Input
                    id="nameZh"
                    value={currentLink?.nameZh || ''}
                    onChange={(e) => setCurrentLink(prev => 
                      ({ ...prev, nameZh: e.target.value })
                    )}
                    placeholder="例如: 关于我们"
                  />
                </div>
              </div>

              <div className="grid gap-2">
                <Label htmlFor="href">链接地址</Label>
                <Input
                  id="href"
                  value={currentLink?.href || ''}
                  onChange={(e) => setCurrentLink(prev => 
                    ({ ...prev, href: e.target.value })
                  )}
                  placeholder="例如: /about 或 https://example.com"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-2">
                  <Label htmlFor="linkSortOrder">排序</Label>
                  <Input
                    id="linkSortOrder"
                    type="number"
                    value={currentLink?.sortOrder || 0}
                    onChange={(e) => setCurrentLink(prev => 
                      ({ ...prev, sortOrder: parseInt(e.target.value) })
                    )}
                  />
                </div>

                <div className="flex flex-col space-y-2 pt-2">
                  <div className="flex items-center space-x-2">
                    <Switch
                      id="linkIsActive"
                      checked={currentLink?.isActive !== false}
                      onCheckedChange={(checked) => setCurrentLink(prev => 
                        ({ ...prev, isActive: checked })
                      )}
                    />
                    <Label htmlFor="linkIsActive">激活</Label>
                  </div>
                  
                  <div className="flex items-center space-x-2">
                    <Switch
                      id="openInNew"
                      checked={currentLink?.openInNew || false}
                      onCheckedChange={(checked) => setCurrentLink(prev => 
                        ({ ...prev, openInNew: checked })
                      )}
                    />
                    <Label htmlFor="openInNew">新窗口打开</Label>
                  </div>
                </div>
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setLinkDialogOpen(false);
                  setCurrentLink({});
                }}
              >
                <X className="mr-2 h-4 w-4" />
                取消
              </Button>
              <Button type="submit">
                <Save className="mr-2 h-4 w-4" />
                保存
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 联系信息编辑对话框 */}
      <Dialog open={contactDialogOpen} onOpenChange={setContactDialogOpen}>
        <DialogContent className="max-w-2xl">
          <form onSubmit={handleSaveContact}>
            <DialogHeader>
              <DialogTitle>
                {currentContact?.id ? '编辑联系信息' : '新建联系信息'}
              </DialogTitle>
            </DialogHeader>
            
            <div className="grid gap-4 py-4">
              <div className="grid gap-2">
                <Label htmlFor="contact-type">类型</Label>
                <Input
                  id="contact-type"
                  value={currentContact?.type || ''}
                  onChange={(e) => setCurrentContact(prev => 
                    prev ? { ...prev, type: e.target.value } : null
                  )}
                  placeholder="例如: email, phone, address"
                  required
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor="contact-label">标签（默认）</Label>
                <Input
                  id="contact-label"
                  value={currentContact?.label || ''}
                  onChange={(e) => setCurrentContact(prev => 
                    prev ? { ...prev, label: e.target.value } : null
                  )}
                  placeholder="例如: Email, Phone, Address"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-2">
                  <Label htmlFor="contact-labelEn">英文标签</Label>
                  <Input
                    id="contact-labelEn"
                    value={currentContact?.labelEn || ''}
                    onChange={(e) => setCurrentContact(prev => 
                      prev ? { ...prev, labelEn: e.target.value } : null
                    )}
                    placeholder="例如: Email"
                  />
                </div>

                <div className="grid gap-2">
                  <Label htmlFor="contact-labelZh">中文标签</Label>
                  <Input
                    id="contact-labelZh"
                    value={currentContact?.labelZh || ''}
                    onChange={(e) => setCurrentContact(prev => 
                      prev ? { ...prev, labelZh: e.target.value } : null
                    )}
                    placeholder="例如: 邮箱"
                  />
                </div>
              </div>

              <div className="grid gap-2">
                <Label htmlFor="contact-value">值</Label>
                <Input
                  id="contact-value"
                  value={currentContact?.value || ''}
                  onChange={(e) => setCurrentContact(prev => 
                    prev ? { ...prev, value: e.target.value } : null
                  )}
                  placeholder="例如: support@yoyomall.com"
                  required
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor="contact-icon">图标名称（Lucide）</Label>
                <Input
                  id="contact-icon"
                  value={currentContact?.icon || ''}
                  onChange={(e) => setCurrentContact(prev => 
                    prev ? { ...prev, icon: e.target.value } : null
                  )}
                  placeholder="例如: Mail, Phone, MapPin"
                />
                <p className="text-xs text-muted-foreground">
                  例如：Mail、Phone、MapPin
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-2">
                  <Label htmlFor="contact-sortOrder">排序</Label>
                  <Input
                    id="contact-sortOrder"
                    type="number"
                    value={currentContact?.sortOrder || 0}
                    onChange={(e) => setCurrentContact(prev => 
                      prev ? { ...prev, sortOrder: parseInt(e.target.value) || 0 } : null
                    )}
                  />
                </div>

                <div className="grid gap-2">
                  <Label htmlFor="contact-isActive">激活状态</Label>
                  <div className="flex items-center space-x-2 pt-2">
                    <Switch
                      id="contact-isActive"
                      checked={currentContact?.isActive || false}
                      onCheckedChange={(checked) => setCurrentContact(prev => 
                        prev ? { ...prev, isActive: checked } : null
                      )}
                    />
                    <Label htmlFor="contact-isActive">
                      {currentContact?.isActive ? '激活' : '禁用'}
                    </Label>
                  </div>
                </div>
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setContactDialogOpen(false);
                  setCurrentContact(null);
                }}
              >
                <X className="mr-2 h-4 w-4" />
                取消
              </Button>
              <Button type="submit">
                <Save className="mr-2 h-4 w-4" />
                保存
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 社交媒体编辑对话框 */}
      <Dialog open={socialDialogOpen} onOpenChange={setSocialDialogOpen}>
        <DialogContent className="max-w-2xl">
          <form onSubmit={handleSaveSocial}>
            <DialogHeader>
              <DialogTitle>
                {currentSocial?.id ? '编辑社交媒体' : '新建社交媒体'}
              </DialogTitle>
            </DialogHeader>
            
            <div className="grid gap-4 py-4">
              <div className="grid gap-2">
                <Label htmlFor="social-name">名称</Label>
                <Input
                  id="social-name"
                  value={currentSocial?.name || ''}
                  onChange={(e) => setCurrentSocial(prev => 
                    prev ? { ...prev, name: e.target.value } : null
                  )}
                  placeholder="例如: Facebook, Twitter, Instagram"
                  required
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor="social-icon">图标名称（Lucide）</Label>
                <Input
                  id="social-icon"
                  value={currentSocial?.icon || ''}
                  onChange={(e) => setCurrentSocial(prev => 
                    prev ? { ...prev, icon: e.target.value } : null
                  )}
                  placeholder="例如: Facebook, Twitter, Instagram, Youtube"
                  required
                />
                <p className="text-xs text-muted-foreground">
                  参考: Facebook, Twitter, Instagram, Youtube, Linkedin等
                </p>
              </div>

              <div className="grid gap-2">
                <Label htmlFor="social-href">链接</Label>
                <Input
                  id="social-href"
                  type="url"
                  value={currentSocial?.href || ''}
                  onChange={(e) => setCurrentSocial(prev => 
                    prev ? { ...prev, href: e.target.value } : null
                  )}
                  placeholder="例如: https://facebook.com/yourpage"
                  required
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor="social-color">颜色类名（Tailwind CSS）</Label>
                <Input
                  id="social-color"
                  value={currentSocial?.color || ''}
                  onChange={(e) => setCurrentSocial(prev => 
                    prev ? { ...prev, color: e.target.value } : null
                  )}
                  placeholder="例如: hover:text-blue-600"
                />
                <p className="text-xs text-muted-foreground">
                  可选，如: hover:text-blue-600, hover:text-pink-500等
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-2">
                  <Label htmlFor="social-sortOrder">排序</Label>
                  <Input
                    id="social-sortOrder"
                    type="number"
                    value={currentSocial?.sortOrder || 0}
                    onChange={(e) => setCurrentSocial(prev => 
                      prev ? { ...prev, sortOrder: parseInt(e.target.value) || 0 } : null
                    )}
                  />
                </div>

                <div className="grid gap-2">
                  <Label htmlFor="social-isActive">激活状态</Label>
                  <div className="flex items-center space-x-2 pt-2">
                    <Switch
                      id="social-isActive"
                      checked={currentSocial?.isActive || false}
                      onCheckedChange={(checked) => setCurrentSocial(prev => 
                        prev ? { ...prev, isActive: checked } : null
                      )}
                    />
                    <Label htmlFor="social-isActive">
                      {currentSocial?.isActive ? '激活' : '禁用'}
                    </Label>
                  </div>
                </div>
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setSocialDialogOpen(false);
                  setCurrentSocial(null);
                }}
              >
                <X className="mr-2 h-4 w-4" />
                取消
              </Button>
              <Button type="submit">
                <Save className="mr-2 h-4 w-4" />
                保存
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      </div>
    </>
  );
}

