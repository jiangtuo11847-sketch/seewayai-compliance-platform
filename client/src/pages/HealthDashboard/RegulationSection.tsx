import React, { useState, useEffect, useCallback } from 'react';
import { getRegulationLibrary, getRegulationUpdates, refreshRegulationUpdates } from '@/api/dashboard';
import type { RegulationCategory, RegulationLatestDynamic, RegulationLibraryItem } from '@shared/api.interface';
import { Card, CardContent } from '@client/src/components/ui/card';
import { Badge } from '@client/src/components/ui/badge';
import { Button } from '@client/src/components/ui/button';
import { Input } from '@client/src/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@client/src/components/ui/dialog';
import { ExternalLink, Scale, Car, Shield, FileText, Navigation, ChevronRight, Clock, RefreshCw, BookOpen, Search } from 'lucide-react';
import { logger } from '@lark-apaas/client-toolkit/logger';

const CATEGORY_CONFIG: Record<string, { label: string; variant: 'default' | 'secondary' | 'outline' | 'destructive'; icon: React.FC<{ className?: string }> }> = {
  geo_compliance: { label: '地理信息合规', variant: 'secondary', icon: Scale },
  vehicle_regulation: { label: '车联网监管', variant: 'default', icon: Car },
  data_security: { label: '数据安全', variant: 'destructive', icon: Shield },
  autonomous_driving: { label: '自动驾驶', variant: 'default', icon: Navigation },
  other: { label: '其他', variant: 'outline', icon: FileText },
};

const CATEGORY_ICONS: Record<string, React.FC<{ className?: string }>> = {
  geo_compliance: Scale,
  vehicle_regulation: Car,
  data_security: Shield,
  autonomous_driving: Navigation,
  other: FileText,
};

function renderExternalLink(url: string | undefined, className?: string) {
  if (!url || !url.trim()) return null;
  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.stopPropagation();
  };
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={handleClick}
      title="打开官方原文"
      className={`shrink-0 flex items-center justify-center rounded hover:bg-muted/50 transition-colors ${className ?? ''}`}
    >
      <ExternalLink className="size-2.5 text-muted-foreground/40 group-hover:text-primary/60 transition-colors" />
    </a>
  );
}

interface RegulationSectionProps {
  latestDynamics: RegulationLatestDynamic[];
}

type TopTab = 'latest' | 'regulation';

const RegulationSection: React.FC<RegulationSectionProps> = ({ latestDynamics }) => {
  const [activeTopTab, setActiveTopTab] = useState<TopTab>('latest');
  const [latestItems, setLatestItems] = useState<RegulationLatestDynamic[]>(latestDynamics);
  const [items, setItems] = useState<RegulationLibraryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeCategory, setActiveCategory] = useState<RegulationCategory | 'all'>('all');
  const [activeLevel, setActiveLevel] = useState<string>('all');
  const [libraryKeyword, setLibraryKeyword] = useState('');
  const [selectedLibraryItem, setSelectedLibraryItem] = useState<RegulationLibraryItem | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [allItems, setAllItems] = useState<RegulationLibraryItem[]>([]);
  const [allTotal, setAllTotal] = useState(0);
  const [allPage, setAllPage] = useState(1);
  const [allLoading, setAllLoading] = useState(false);

  const loadLatestItems = useCallback(async () => {
    const res = await getRegulationUpdates(undefined, 1, 8);
    setLatestItems(res.items.map((item) => ({
      id: item.id,
      title: item.title,
      category: item.category,
      publishDate: item.publishDate,
      status: item.status,
      sourceUrl: item.sourceUrl,
    })));
  }, []);

  const loadRegulationItems = useCallback(async () => {
      try {
        const res = await getRegulationLibrary({
          category: activeCategory === 'all' ? undefined : activeCategory,
          level: activeLevel === 'all' ? undefined : activeLevel,
          keyword: libraryKeyword || undefined,
          page: 1,
          pageSize: 6,
        });
        setItems(res.items);
      } catch (err) {
        logger.error('Failed to fetch regulation library', err);
      } finally {
        setLoading(false);
      }
  }, [activeCategory, activeLevel, libraryKeyword]);

  useEffect(() => {
    setLatestItems(latestDynamics);
  }, [latestDynamics]);

  useEffect(() => {
    loadRegulationItems();
  }, [loadRegulationItems]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      loadLatestItems().catch((err) => logger.error('Failed to auto refresh regulation updates', err));
    }, 5 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [loadLatestItems]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshRegulationUpdates();
      await Promise.all([loadLatestItems(), loadRegulationItems()]);
    } catch (err) {
      logger.error('Failed to refresh regulation updates', err);
    } finally {
      setRefreshing(false);
    }
  };

  const loadAllItems = useCallback(async (page: number) => {
    setAllLoading(true);
    try {
      const res = await getRegulationLibrary({
        category: activeCategory === 'all' ? undefined : activeCategory,
        level: activeLevel === 'all' ? undefined : activeLevel,
        keyword: libraryKeyword || undefined,
        page,
        pageSize: 10,
      });
      if (page === 1) {
        setAllItems(res.items);
      } else {
        setAllItems((prev) => [...prev, ...res.items]);
      }
      setAllTotal(res.total);
      setAllPage(page);
    } catch (err) {
      logger.error('Failed to fetch all regulation library items', err);
    } finally {
      setAllLoading(false);
    }
  }, [activeCategory, activeLevel, libraryKeyword]);

  const handleViewAll = () => {
    setAllPage(1);
    setAllItems([]);
    setDialogOpen(true);
    loadAllItems(1);
  };

  const categories: Array<{ key: RegulationCategory | 'all'; label: string }> = [
    { key: 'all', label: '全部' },
    { key: 'geo_compliance', label: '地理信息合规' },
    { key: 'vehicle_regulation', label: '车联网监管' },
    { key: 'data_security', label: '数据安全' },
    { key: 'autonomous_driving', label: '自动驾驶' },
  ];

  const levelFilters = [
    'all',
    '法律',
    '行政法规',
    '部门规章',
    '部门规范性文件',
    '强制性国家标准',
    '推荐性国家标准',
    '推荐性行业标准',
    '地方性法规',
    '地方政府规章',
    '地方规范性文件',
    '地方标准',
  ];

  const categoryOrder: RegulationCategory[] = ['data_security', 'vehicle_regulation', 'geo_compliance', 'autonomous_driving', 'other'];
  const groupedDynamics = latestItems.reduce<Record<string, RegulationLatestDynamic[]>>((acc, item) => {
    const cat = item.category || 'other';
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(item);
    return acc;
  }, {});
  const sortedGroups = categoryOrder
    .filter((cat) => groupedDynamics[cat])
    .map((cat) => ({ category: cat, items: groupedDynamics[cat] }));

  return (
    <>
      <Card>
        <CardContent className="pt-4">
          <div className="flex items-center gap-3 mb-3">
            <button
              onClick={() => setActiveTopTab('latest')}
              className={`text-sm font-medium pb-1 border-b-2 transition-colors ${
                activeTopTab === 'latest'
                  ? 'border-primary text-foreground'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              }`}
            >
              法规动态
            </button>
            <button
              onClick={() => setActiveTopTab('regulation')}
              className={`text-sm font-medium pb-1 border-b-2 transition-colors ${
                activeTopTab === 'regulation'
                  ? 'border-primary text-foreground'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              }`}
            >
              法规库
            </button>
            {activeTopTab === 'regulation' && (
              <Button variant="ghost" size="sm" className="text-xs h-6 px-2 ml-auto" onClick={handleViewAll}>
                查看更多 <ChevronRight className="size-3 ml-0.5" />
              </Button>
            )}
            {activeTopTab === 'latest' && (
              <Button variant="ghost" size="sm" className="text-xs h-6 px-2 ml-auto" onClick={handleRefresh} disabled={refreshing}>
                <RefreshCw className={`size-3 mr-1 ${refreshing ? 'animate-spin' : ''}`} />
                刷新
              </Button>
            )}
          </div>

          {/* Latest Dynamics view */}
          {activeTopTab === 'latest' && (
            <div className="flex flex-col gap-2">
              {sortedGroups.length === 0 ? (
                <div className="flex items-center justify-center py-8 text-sm text-muted-foreground">暂无动态</div>
              ) : (
                sortedGroups.map(({ category, items: groupItems }) => {
                  const config = CATEGORY_CONFIG[category] ?? CATEGORY_CONFIG.other;
                  const GroupIcon = CATEGORY_ICONS[category] ?? FileText;
                  return (
                    <div key={category}>
                      <div className="flex items-center gap-1.5 mb-1">
                        <GroupIcon className="size-3 text-muted-foreground" />
                        <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide">
                          {config.label}
                        </span>
                      </div>
                      <div className="flex flex-col gap-0.5 pl-1">
                        {groupItems.slice(0, 4).map((item) => (
                          <div
                            key={item.id}
                            className="flex items-center gap-2 py-1 px-2 rounded hover:bg-accent/30 transition-colors group"
                          >
                            <Clock className="size-3 shrink-0 text-muted-foreground/60" />
                            <span className="text-xs truncate flex-1 group-hover:text-primary transition-colors">{item.title}</span>
                            <span className="text-[10px] text-muted-foreground shrink-0 tabular-nums">
                              {item.publishDate ? item.publishDate.slice(5) : ''}
                            </span>
                            {renderExternalLink(item.sourceUrl)}
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* Regulation view */}
          {activeTopTab === 'regulation' && (
            <>
              <div className="flex flex-col gap-2 mb-3">
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 size-3 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={libraryKeyword}
                    onChange={(e) => { setLibraryKeyword(e.target.value); setLoading(true); }}
                    placeholder="搜索法规、场景、要求"
                    className="h-8 pl-7 text-xs"
                  />
                </div>
                <div className="flex gap-1 flex-wrap">
                  {categories.map((c) => (
                    <button
                      key={c.key}
                      onClick={() => { setActiveCategory(c.key); setLoading(true); }}
                      className={`px-2 py-0.5 text-[10px] rounded transition-colors ${
                        activeCategory === c.key
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-muted/50 text-muted-foreground hover:bg-muted'
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
                <div className="flex gap-1 flex-wrap">
                  {levelFilters.map((level) => (
                    <button
                      key={level}
                      onClick={() => { setActiveLevel(level); setLoading(true); }}
                      className={`px-2 py-0.5 text-[10px] rounded transition-colors ${
                        activeLevel === level
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-muted/50 text-muted-foreground hover:bg-muted'
                      }`}
                    >
                      {level === 'all' ? '全部层级' : level}
                    </button>
                  ))}
                </div>
              </div>

              {loading ? (
                <div className="flex items-center justify-center py-8 text-sm text-muted-foreground">加载中...</div>
              ) : items.length === 0 ? (
                <div className="flex items-center justify-center py-8 text-sm text-muted-foreground">暂未收录匹配法规</div>
              ) : (
                <div className="flex flex-col gap-2">
                  {items.map((item) => {
                    const config = CATEGORY_CONFIG[item.category] ?? CATEGORY_CONFIG.other;
                    return (
                      <div
                        key={item.id}
                        onClick={() => setSelectedLibraryItem(item)}
                        className="cursor-pointer p-2 rounded-lg border border-border/40 hover:bg-accent/30 transition-colors group"
                      >
                        <div className="flex items-center gap-2">
                          <Badge variant={config.variant} className="text-[9px] h-4 px-1.5 shrink-0">{config.label}</Badge>
                          <span className="text-xs font-medium truncate flex-1 group-hover:text-primary transition-colors">{item.title}</span>
                          <BookOpen className="size-3 text-muted-foreground shrink-0" />
                        </div>
                        <div className="mt-1 flex items-center gap-2 text-[10px] text-muted-foreground">
                          <span>{item.level}</span>
                          <span>{item.authority}</span>
                          <span className="tabular-nums">{item.effectiveDate}</span>
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground line-clamp-2 leading-relaxed">{item.summary}</p>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-hidden flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center justify-between">
              <span>法规库 - 全部列表</span>
              <span className="text-xs font-normal text-muted-foreground">共 {allTotal} 条</span>
            </DialogTitle>
          </DialogHeader>
          <div className="flex-1 overflow-y-auto pr-1">
            <div className="flex flex-col gap-2">
              {allItems.map((item) => {
                const config = CATEGORY_CONFIG[item.category] ?? CATEGORY_CONFIG.other;
                return (
                  <div
                    key={item.id}
                    onClick={() => setSelectedLibraryItem(item)}
                    className="cursor-pointer flex gap-3 p-3 rounded-lg border border-border/40 hover:bg-accent/30 transition-colors group"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="text-sm font-medium leading-snug group-hover:text-primary transition-colors">{item.title}</h4>
                        <BookOpen className="size-4 mt-0.5 text-muted-foreground shrink-0" />
                      </div>
                      <div className="flex items-center gap-2 mt-1">
                        <Badge variant={config.variant} className="text-[10px] h-4 px-1.5">{config.label}</Badge>
                        <span className="text-[10px] text-muted-foreground">{item.level}</span>
                        <span className="text-[10px] text-muted-foreground">{item.authority}</span>
                        <span className="text-[10px] text-muted-foreground">{item.effectiveDate}</span>
                      </div>
                      {item.summary && (
                        <p className="text-xs text-muted-foreground mt-1.5 line-clamp-2 leading-relaxed">{item.summary}</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            {allItems.length < allTotal && (
              <div className="flex justify-center py-3">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => loadAllItems(allPage + 1)}
                  disabled={allLoading}
                >
                  {allLoading ? '加载中...' : '加载更多'}
                </Button>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(selectedLibraryItem)} onOpenChange={(open) => !open && setSelectedLibraryItem(null)}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-hidden flex flex-col">
          {selectedLibraryItem && (
            <>
              <DialogHeader>
                <DialogTitle className="leading-snug">{selectedLibraryItem.title}</DialogTitle>
              </DialogHeader>
              <div className="flex-1 overflow-y-auto pr-1">
                <div className="flex flex-wrap items-center gap-2 mb-4">
                  <Badge variant={(CATEGORY_CONFIG[selectedLibraryItem.category] ?? CATEGORY_CONFIG.other).variant}>
                    {(CATEGORY_CONFIG[selectedLibraryItem.category] ?? CATEGORY_CONFIG.other).label}
                  </Badge>
                  <Badge variant="outline">{selectedLibraryItem.level}</Badge>
                  <Badge variant="outline">{selectedLibraryItem.status}</Badge>
                  <span className="text-xs text-muted-foreground">{selectedLibraryItem.authority}</span>
                  <span className="text-xs text-muted-foreground">施行：{selectedLibraryItem.effectiveDate}</span>
                </div>

                <section className="space-y-2 mb-4">
                  <h4 className="text-sm font-semibold">法规摘要</h4>
                  <p className="text-sm text-muted-foreground leading-relaxed">{selectedLibraryItem.summary}</p>
                </section>

                <section className="space-y-2 mb-4">
                  <h4 className="text-sm font-semibold">适用场景</h4>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedLibraryItem.applicableScenarios.map((scenario) => (
                      <Badge key={scenario} variant="outline" className="font-normal">{scenario}</Badge>
                    ))}
                  </div>
                </section>

                <section className="space-y-2 mb-4">
                  <h4 className="text-sm font-semibold">关键合规要求</h4>
                  <ul className="space-y-1.5">
                    {selectedLibraryItem.keyRequirements.map((requirement) => (
                      <li key={requirement} className="text-sm text-muted-foreground leading-relaxed flex gap-2">
                        <span className="mt-2 size-1 shrink-0 rounded-full bg-primary" />
                        <span>{requirement}</span>
                      </li>
                    ))}
                  </ul>
                </section>

                <section className="space-y-2 mb-4">
                  <h4 className="text-sm font-semibold">平台落地动作</h4>
                  <ul className="space-y-1.5">
                    {selectedLibraryItem.platformActions.map((action) => (
                      <li key={action} className="text-sm text-muted-foreground leading-relaxed flex gap-2">
                        <span className="mt-2 size-1 shrink-0 rounded-full bg-primary" />
                        <span>{action}</span>
                      </li>
                    ))}
                  </ul>
                </section>

                <section className="space-y-2">
                  <h4 className="text-sm font-semibold">标签</h4>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedLibraryItem.tags.map((tag) => (
                      <Badge key={tag} variant="secondary" className="font-normal">{tag}</Badge>
                    ))}
                  </div>
                </section>

                <div className="mt-5 pt-4 border-t">
                  <a
                    href={selectedLibraryItem.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-8 items-center gap-2 rounded-md border px-3 text-xs text-foreground hover:bg-accent"
                  >
                    <ExternalLink className="size-3.5" />
                    查看官方原文
                  </a>
                  <span className="ml-2 text-xs text-muted-foreground">原文来源用于复核，站内内容用于日常知识库阅览</span>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
};

export default RegulationSection;
