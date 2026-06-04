import React, { useEffect, useState, useCallback } from 'react';
import type { IndustryDynamicItem, IndustryDynamicCategory, IndustryDynamicType, IndustryDynamicListResponse } from '@shared/api.interface';
import { getIndustryDynamics, refreshIndustryDynamics } from '@/api/dashboard';
import { Card, CardContent } from '@client/src/components/ui/card';
import { Badge } from '@client/src/components/ui/badge';
import { Button } from '@client/src/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@client/src/components/ui/dialog';
import { Car, Navigation, MapPin, Shield, ChevronRight, ExternalLink, RefreshCw } from 'lucide-react';
import { logger } from '@lark-apaas/client-toolkit/logger';

const CATEGORY_CONFIG: Record<string, { label: string; icon: React.FC<{ className?: string }> }> = {
  connected_vehicle: { label: '车联网', icon: Car },
  autonomous_driving: { label: '自动驾驶', icon: Navigation },
  geo_info: { label: '地理信息', icon: MapPin },
  cyber_security: { label: '网络安全', icon: Shield },
};

const DYNAMIC_TYPE_CONFIG: Record<string, { label: string; variant: 'default' | 'secondary' | 'outline' | 'destructive' }> = {
  tech_innovation: { label: '技术创新', variant: 'default' },
  industry_news: { label: '行业新闻', variant: 'secondary' },
  regulatory_update: { label: '监管动态', variant: 'outline' },
  warning_case: { label: '警示案例', variant: 'destructive' },
};

function renderExternalLink(url: string | undefined, className?: string) {
  if (!url || !url.trim()) return null;
  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    window.open(url, '_blank', 'noopener,noreferrer');
  };
  return (
    <button
      type="button"
      onClick={handleClick}
      className={`shrink-0 flex items-center justify-center rounded hover:bg-muted/50 transition-colors ${className ?? ''}`}
    >
      <ExternalLink className="size-2.5 text-muted-foreground/40 group-hover:text-primary/60 transition-colors" />
    </button>
  );
}

interface IndustryDynamicSectionProps {
  dynamics: IndustryDynamicItem[];
}

const IndustryDynamicSection: React.FC<IndustryDynamicSectionProps> = ({ dynamics }) => {
  const [latestDynamics, setLatestDynamics] = useState<IndustryDynamicItem[]>(dynamics);
  const [activeCategory, setActiveCategory] = useState<IndustryDynamicCategory | IndustryDynamicType | 'all'>('all');
  const [refreshing, setRefreshing] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [allItems, setAllItems] = useState<IndustryDynamicItem[]>([]);
  const [allTotal, setAllTotal] = useState(0);
  const [allPage, setAllPage] = useState(1);
  const [allLoading, setAllLoading] = useState(false);

  const filteredDynamics = activeCategory === 'all'
    ? latestDynamics
    : activeCategory === 'warning_case'
      ? latestDynamics.filter((d) => d.dynamicType === 'warning_case')
      : latestDynamics.filter((d) => d.category === activeCategory);

  const loadLatestItems = useCallback(async () => {
    const res = await getIndustryDynamics(undefined, 1, 8);
    setLatestDynamics(res.items);
  }, []);

  useEffect(() => {
    setLatestDynamics(dynamics);
  }, [dynamics]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      loadLatestItems().catch((err) => logger.error('Failed to auto refresh industry dynamics', err));
    }, 5 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [loadLatestItems]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshIndustryDynamics();
      await loadLatestItems();
    } catch (err) {
      logger.error('Failed to refresh industry dynamics', err);
    } finally {
      setRefreshing(false);
    }
  };

  const loadAllItems = useCallback(async (page: number, category?: string) => {
    setAllLoading(true);
    try {
      const res: IndustryDynamicListResponse = await getIndustryDynamics(
        category === 'all' ? undefined : category,
        page,
        10,
      );
      if (page === 1) {
        setAllItems(res.items);
      } else {
        setAllItems((prev) => [...prev, ...res.items]);
      }
      setAllTotal(res.total);
      setAllPage(page);
    } catch (err) {
      logger.error('Failed to fetch industry dynamics', err);
    } finally {
      setAllLoading(false);
    }
  }, []);

  const handleViewAll = () => {
    setAllPage(1);
    setAllItems([]);
    setDialogOpen(true);
    loadAllItems(1, activeCategory);
  };

  const categories: Array<{ key: IndustryDynamicCategory | IndustryDynamicType | 'all'; label: string; isWarning?: boolean }> = [
    { key: 'all', label: '全部' },
    { key: 'warning_case', label: '警示案例', isWarning: true },
    { key: 'connected_vehicle', label: '车联网' },
    { key: 'autonomous_driving', label: '自动驾驶' },
    { key: 'geo_info', label: '地理信息' },
  ];

  return (
    <>
      <Card>
        <CardContent className="pt-4">
          <div className="flex items-center justify-between mb-1">
            <div>
              <h3 className="text-sm font-semibold">行业简报</h3>
              <p className="text-[10px] text-muted-foreground mt-0.5">车联网·自动驾驶·地理信息·网络安全</p>
            </div>
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="sm" className="text-xs h-6 px-2 shrink-0" onClick={handleRefresh} disabled={refreshing}>
                <RefreshCw className={`size-3 mr-1 ${refreshing ? 'animate-spin' : ''}`} />
                刷新
              </Button>
              <Button variant="ghost" size="sm" className="text-xs h-6 px-2 shrink-0" onClick={handleViewAll}>
                查看更多 <ChevronRight className="size-3 ml-0.5" />
              </Button>
            </div>
          </div>

          <div className="flex gap-1 mb-3 mt-2 flex-wrap">
            {categories.map((c) => (
              <button
                key={c.key}
                onClick={() => setActiveCategory(c.key)}
                className={`px-2 py-0.5 text-[10px] rounded transition-colors ${
                  activeCategory === c.key
                    ? c.isWarning
                      ? 'bg-red-600 text-white'
                      : 'bg-primary text-primary-foreground'
                    : c.isWarning
                      ? 'bg-red-50 text-red-600 hover:bg-red-100'
                      : 'bg-muted/50 text-muted-foreground hover:bg-muted'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          {filteredDynamics.length === 0 ? (
            <div className="flex items-center justify-center py-8 text-sm text-muted-foreground">暂无动态</div>
          ) : (
            <div className="flex flex-col gap-2">
              {filteredDynamics.slice(0, 5).map((item) => {
                const typeConfig = DYNAMIC_TYPE_CONFIG[item.dynamicType] ?? DYNAMIC_TYPE_CONFIG.industry_news;
                return (
                  <div
                    key={item.id}
                    className="flex items-center gap-2 p-2 rounded-lg border border-border/40 hover:bg-accent/30 transition-colors group"
                  >
                    <Badge variant={typeConfig.variant} className="text-[9px] h-4 px-1.5 shrink-0">{typeConfig.label}</Badge>
                    <span className="text-xs font-medium truncate flex-1 group-hover:text-primary transition-colors">{item.title}</span>
                    <span className="text-[10px] text-muted-foreground shrink-0 tabular-nums">{item.publishDate}</span>
                    {renderExternalLink(item.sourceUrl)}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-hidden flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center justify-between">
              <span>行业动态 - 全部列表</span>
              <span className="text-xs font-normal text-muted-foreground">共 {allTotal} 条</span>
            </DialogTitle>
          </DialogHeader>
          <div className="flex gap-1 mb-3">
            {categories.map((c) => (
              <button
                key={c.key}
                onClick={() => {
                  setActiveCategory(c.key);
                  setAllPage(1);
                  setAllItems([]);
                  loadAllItems(1, c.key);
                }}
                className={`px-2 py-0.5 text-[10px] rounded transition-colors ${
                  activeCategory === c.key
                    ? c.isWarning
                      ? 'bg-red-600 text-white'
                      : 'bg-primary text-primary-foreground'
                    : c.isWarning
                      ? 'bg-red-50 text-red-600 hover:bg-red-100'
                      : 'bg-muted/50 text-muted-foreground hover:bg-muted'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
          <div className="flex-1 overflow-y-auto pr-1">
            <div className="flex flex-col gap-2">
              {allItems.map((item) => {
                const catConfig = CATEGORY_CONFIG[item.category];
                const typeConfig = DYNAMIC_TYPE_CONFIG[item.dynamicType] ?? DYNAMIC_TYPE_CONFIG.industry_news;
                return (
                  <div
                    key={item.id}
                    className="flex gap-3 p-3 rounded-lg border border-border/40 hover:bg-accent/30 transition-colors group"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 mb-1">
                        <Badge variant={typeConfig.variant} className="text-[10px] h-4 px-1.5">{typeConfig.label}</Badge>
                        {catConfig && (
                          <span className="text-[10px] text-muted-foreground">{catConfig.label}</span>
                        )}
                        <span className="text-[10px] text-muted-foreground ml-auto tabular-nums">{item.publishDate}</span>
                      </div>
                      <h4 className="text-sm font-medium leading-snug group-hover:text-primary transition-colors">{item.title}</h4>
                      {item.summary && (
                        <p className="text-xs text-muted-foreground mt-1 line-clamp-2 leading-relaxed">{item.summary}</p>
                      )}
                    </div>
                    {renderExternalLink(item.sourceUrl, 'size-5 mt-1')}
                  </div>
                );
              })}
            </div>
            {allItems.length < allTotal && (
              <div className="flex justify-center py-3">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => loadAllItems(allPage + 1, activeCategory)}
                  disabled={allLoading}
                >
                  {allLoading ? '加载中...' : '加载更多'}
                </Button>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default IndustryDynamicSection;
