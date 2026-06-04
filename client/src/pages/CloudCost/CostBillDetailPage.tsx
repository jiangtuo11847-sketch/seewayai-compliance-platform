import { useState, useEffect, useCallback } from 'react';
import { downloadBillConfirmation, getBillList, importBills, updateBillAttribution } from '@client/src/api/cloud-cost';
import type { CostBillItem } from '@shared/api.interface';
import { Table } from '@lark-apaas/client-toolkit/antd-table';
import type { ColumnsType } from 'antd/es/table';
import { Card, CardContent } from '@client/src/components/ui/card';
import { Button } from '@client/src/components/ui/button';
import { Badge } from '@client/src/components/ui/badge';
import { Input } from '@client/src/components/ui/input';
import { Calendar } from '@client/src/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@client/src/components/ui/popover';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@client/src/components/ui/dialog';
import { CanRole } from '@/lib/auth';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Search, CalendarIcon, Upload, FileSpreadsheet, Pencil, Download } from 'lucide-react';
import { logger } from '@lark-apaas/client-toolkit/logger';
import { useProjectFilter } from '@client/src/hooks/useProjectFilter';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import dayjs from 'dayjs';
import * as XLSX from 'xlsx';
import { toast } from 'sonner';

function formatAmount(amount: number): string {
  if (amount >= 10000) return `¥${(amount / 10000).toFixed(2)}万`;
  return `¥${amount.toFixed(2)}`;
}

type BillRangePreset = 'month' | 'quarter' | 'year';

function getBillRange(preset: BillRangePreset) {
  const now = dayjs();
  if (preset === 'quarter') {
    const qMonth = Math.floor(now.month() / 3) * 3;
    return {
      startDate: now.month(qMonth).startOf('month').format('YYYY-MM-DD'),
      endDate: now.month(qMonth + 2).endOf('month').format('YYYY-MM-DD'),
    };
  }
  if (preset === 'year') {
    return {
      startDate: now.startOf('year').format('YYYY-MM-DD'),
      endDate: now.endOf('year').format('YYYY-MM-DD'),
    };
  }
  return {
    startDate: now.startOf('month').format('YYYY-MM-DD'),
    endDate: now.endOf('month').format('YYYY-MM-DD'),
  };
}

function getInitialRangePreset(startDate: string, endDate: string): BillRangePreset | 'custom' {
  if (!startDate || !endDate) return 'custom';
  const presets: BillRangePreset[] = ['month', 'quarter', 'year'];
  return presets.find((preset) => {
    const range = getBillRange(preset);
    return range.startDate === startDate && range.endDate === endDate;
  }) ?? 'custom';
}

export default function CostBillDetailPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { selectedProjectId, setSelectedProjectId } = useProjectFilter();
  const projectIdFromUrl = searchParams.get('projectId');
  const onlyAnomaly = searchParams.get('anomaly') === 'true';
  const initialStartDate = searchParams.get('startDate') || '';
  const initialEndDate = searchParams.get('endDate') || '';

  const [linkedAccountId, setLinkedAccountId] = useState(searchParams.get('linkedAccountId') || '');
  const [productCode, setProductCode] = useState(searchParams.get('productCode') || searchParams.get('resourceType') || '');
  const [belongCompany, setBelongCompany] = useState(searchParams.get('belongCompany') || '');
  const [costCenter, setCostCenter] = useState(searchParams.get('costCenter') || '');
  const [ownerFilter, setOwnerFilter] = useState(searchParams.get('owner') || '');
  const [startDate, setStartDate] = useState(initialStartDate);
  const [endDate, setEndDate] = useState(initialEndDate);
  const [rangePreset, setRangePreset] = useState<BillRangePreset | 'custom'>(getInitialRangePreset(initialStartDate, initialEndDate));
  const [page, setPage] = useState(1);
  const [data, setData] = useState<CostBillItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (projectIdFromUrl && projectIdFromUrl !== selectedProjectId) {
      setSelectedProjectId(projectIdFromUrl);
    }
  }, [projectIdFromUrl, selectedProjectId, setSelectedProjectId]);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getBillList({
        page,
        pageSize: 20,
        accountId: linkedAccountId || undefined,
        resourceType: productCode || undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        projectId: selectedProjectId ?? undefined,
        belongCompany: belongCompany || undefined,
        costCenter: costCenter || undefined,
        owner: ownerFilter || undefined,
        productCode: productCode || undefined,
        linkedAccountId: linkedAccountId || undefined,
      });
      const filteredItems = onlyAnomaly ? res.items.filter((item) => item.isAnomaly) : res.items;
      setData(filteredItems);
      setTotal(onlyAnomaly ? filteredItems.length : res.total);
    } catch (err) {
      logger.error('Failed to fetch bill list:', err);
    } finally {
      setLoading(false);
    }
  }, [page, linkedAccountId, productCode, startDate, endDate, selectedProjectId, belongCompany, costCenter, ownerFilter, onlyAnomaly]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const [importOpen, setImportOpen] = useState(false);
  const [importPreview, setImportPreview] = useState<Array<Record<string, unknown>>>([]);
  const [importing, setImporting] = useState(false);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      const data = evt.target?.result;
      const workbook = XLSX.read(data, { type: 'binary' });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const jsonData = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);
      setImportPreview(jsonData);
    };
    reader.readAsBinaryString(file);
  };

  const handleImport = async () => {
    if (importPreview.length === 0) return;
    setImporting(true);
    try {
      const items = importPreview.map((row) => ({
        accountId: String(row['账号ID'] ?? row['accountId'] ?? row['Invoice ID'] ?? row['invoiceId'] ?? ''),
        resourceType: String(row['资源类型'] ?? row['resourceType'] ?? row['Product Code'] ?? row['productCode'] ?? ''),
        costDate: String(row['费用日期'] ?? row['costDate'] ?? row['Record Type'] ?? row['recordType'] ?? ''),
        amount: Number(row['金额'] ?? row['amount'] ?? row['Total Cost'] ?? row['totalCost'] ?? 0),
        belongCompany: String(row['所属公司'] ?? row['belongCompany'] ?? ''),
        costCenter: String(row['成本中心'] ?? row['costCenter'] ?? ''),
        invoiceId: String(row['Invoice ID'] ?? row['invoiceId'] ?? ''),
        payerAccountId: String(row['Payer Account ID'] ?? row['payerAccountId'] ?? ''),
        linkedAccountId: String(row['Linked Account ID'] ?? row['linkedAccountId'] ?? ''),
        linkedAccountName: String(row['Linked Account Name'] ?? row['linkedAccountName'] ?? ''),
        recordType: String(row['Record Type'] ?? row['recordType'] ?? ''),
        productCode: String(row['Product Code'] ?? row['productCode'] ?? ''),
        productName: String(row['Product Name'] ?? row['productName'] ?? ''),
        usageType: String(row['Usage Type'] ?? row['usageType'] ?? ''),
        itemDescription: String(row['Item Description'] ?? row['itemDescription'] ?? ''),
        usageQuantity: Number(row['Usage Quantity'] ?? row['usageQuantity'] ?? 0),
        costBeforeTax: Number(row['Cost Before Tax'] ?? row['costBeforeTax'] ?? 0),
        credits: Number(row['Credits'] ?? row['credits'] ?? 0),
        taxAmount: Number(row['Tax Amount'] ?? row['taxAmount'] ?? 0),
        taxType: String(row['Tax Type'] ?? row['taxType'] ?? ''),
        totalCost: Number(row['Total Cost'] ?? row['totalCost'] ?? 0),
        currencyCode: String(row['Currency Code'] ?? row['currencyCode'] ?? ''),
      }));
      const result = await importBills(items);
      toast.success(`成功导入 ${result.count} 条账单`);
      setImportOpen(false);
      setImportPreview([]);
      fetchData();
    } catch (err) {
      logger.error('导入账单失败', err);
      toast.error('导入失败，请检查数据格式');
    } finally {
      setImporting(false);
    }
  };

  const [editItem, setEditItem] = useState<CostBillItem | null>(null);
  const [editCompany, setEditCompany] = useState('');
  const [editCostCenter, setEditCostCenter] = useState('');
  const [editOwner, setEditOwner] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const openEditDialog = (item: CostBillItem) => {
    setEditItem(item);
    setEditCompany(item.belongCompany);
    setEditCostCenter(item.costCenter);
    setEditOwner(item.owner || null);
  };

  const handleSaveAttribution = async () => {
    if (!editItem) return;
    setSaving(true);
    try {
      await updateBillAttribution(editItem.id, {
        belongCompany: editCompany,
        costCenter: editCostCenter,
        owner: editOwner ?? '',
      });
      toast.success('成本归属已更新');
      setEditItem(null);
      fetchData();
    } catch (err) {
      logger.error('更新成本归属失败', err);
      toast.error('更新失败');
    } finally {
      setSaving(false);
    }
  };

  const handleSearch = () => {
    setPage(1);
    fetchData();
  };

  const applyRangePreset = (preset: BillRangePreset) => {
    const range = getBillRange(preset);
    setRangePreset(preset);
    setStartDate(range.startDate);
    setEndDate(range.endDate);
    setPage(1);
  };

  const getExportMonth = () => {
    const source = startDate || endDate || dayjs().format('YYYY-MM-DD');
    return dayjs(source).format('YYYY-MM');
  };

  const handleDownloadConfirmation = async () => {
    const month = getExportMonth();
    if (!selectedProjectId) {
      toast.warning('请先选择一个项目后再下载客户确认账单');
      return;
    }
    setExporting(true);
    try {
      const { blob, fileName } = await downloadBillConfirmation({
        projectId: selectedProjectId,
        month,
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast.success(`已生成 ${month} 客户确认账单`);
    } catch (err) {
      logger.error('下载客户确认账单失败', err);
      toast.error('下载失败，请确认该月份存在可计算金额的账单');
    } finally {
      setExporting(false);
    }
  };

  const titleParts: string[] = [];
  if (linkedAccountId) titleParts.push(`关联账号: ${linkedAccountId}`);
  if (productCode) titleParts.push(`产品: ${productCode}`);
  if (belongCompany) titleParts.push(`公司: ${belongCompany}`);
  if (costCenter) titleParts.push(`成本中心: ${costCenter}`);
  if (ownerFilter) titleParts.push('负责人筛选');
  const title = `账单详情${titleParts.length ? ' - ' + titleParts.join(' / ') : ''}`;

  const columns: ColumnsType<CostBillItem> = [
    {
      title: '关联账号',
      dataIndex: 'linkedAccountId',
      key: 'linkedAccountId',
      width: 140,
      render: (_: string, record: CostBillItem) => record.linkedAccountName || record.linkedAccountId || '-',
    },
    {
      title: '产品',
      dataIndex: 'productCode',
      key: 'productCode',
      width: 120,
      render: (_: string, record: CostBillItem) => record.productName || record.productCode || '-',
    },
    { title: '费用日期', dataIndex: 'costDate', key: 'costDate', width: 120 },
    {
      title: '总成本',
      dataIndex: 'totalCost',
      key: 'totalCost',
      width: 120,
      render: (val: number) => formatAmount(val ?? 0),
    },
    {
      title: '税前成本',
      dataIndex: 'costBeforeTax',
      key: 'costBeforeTax',
      width: 120,
      render: (val: number) => formatAmount(val ?? 0),
    },
    {
      title: '税额',
      dataIndex: 'taxAmount',
      key: 'taxAmount',
      width: 100,
      render: (val: number) => formatAmount(val ?? 0),
    },
    {
      title: '使用量',
      dataIndex: 'usageQuantity',
      key: 'usageQuantity',
      width: 100,
      render: (val: number) => val ?? '-',
    },
    { title: '所属公司', dataIndex: 'belongCompany', key: 'belongCompany', width: 140 },
    { title: '成本中心', dataIndex: 'costCenter', key: 'costCenter', width: 120 },
    {
      title: '负责人',
      dataIndex: 'owner',
      key: 'owner',
      width: 120,
      render: (val: string) => <span>{val || '-'}</span>,
    },
    {
      title: '费用描述',
      dataIndex: 'itemDescription',
      key: 'itemDescription',
      width: 200,
      ellipsis: true,
    },
    {
      title: '异常',
      dataIndex: 'isAnomaly',
      key: 'isAnomaly',
      width: 80,
      render: (val: boolean) => (
        <Badge variant={val ? 'destructive' : 'secondary'}>
          {val ? '是' : '否'}
        </Badge>
      ),
    },
    {
      title: '操作',
      key: 'action',
      width: 60,
      render: (_: unknown, record: CostBillItem) => (
        <CanRole roles={['maintainer', 'admin']} fallback={null}>
          <Button variant="ghost" size="icon" className="size-7" onClick={() => openEditDialog(record)}>
            <Pencil className="size-3.5" />
          </Button>
        </CanRole>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-4 p-4">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => navigate('/cloud-cost')}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <h1 className="text-xl font-semibold">{title || '账单详情'}</h1>
        <Button variant="outline" className="ml-auto" onClick={handleDownloadConfirmation} disabled={exporting}>
          <Download className="mr-1 size-4" />
          {exporting ? '生成中...' : `${getExportMonth()} 客户确认账单`}
        </Button>
        <CanRole roles={['maintainer', 'admin']} fallback={null}>
          <Button variant="outline" onClick={() => setImportOpen(true)}>
            <Upload className="mr-1 size-4" />
            导入账单
          </Button>
        </CanRole>
      </div>

      {/* Filter Bar */}
      <Card>
        <CardContent className="pt-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex flex-col gap-1">
              <label className="text-sm text-muted-foreground">关联账号</label>
              <Input
                value={linkedAccountId}
                onChange={(e) => setLinkedAccountId(e.target.value)}
                placeholder="输入关联账号ID"
                className="w-40"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-sm text-muted-foreground">产品</label>
              <Input
                value={productCode}
                onChange={(e) => setProductCode(e.target.value)}
                placeholder="输入产品代码"
                className="w-40"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-sm text-muted-foreground">开始日期</label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className={cn('w-36 justify-start text-left font-normal', !startDate && 'text-muted-foreground')}>
                    <CalendarIcon className="mr-1 h-4 w-4" />
                    {startDate ? format(new Date(startDate), 'yyyy-MM-dd') : '选择日期'}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0">
                  <Calendar mode="single" selected={startDate ? new Date(startDate) : undefined} onSelect={(d) => { setRangePreset('custom'); setStartDate(d ? format(d, 'yyyy-MM-dd') : ''); }} initialFocus />
                </PopoverContent>
              </Popover>
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-sm text-muted-foreground">结束日期</label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className={cn('w-36 justify-start text-left font-normal', !endDate && 'text-muted-foreground')}>
                    <CalendarIcon className="mr-1 h-4 w-4" />
                    {endDate ? format(new Date(endDate), 'yyyy-MM-dd') : '选择日期'}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0">
                  <Calendar mode="single" selected={endDate ? new Date(endDate) : undefined} onSelect={(d) => { setRangePreset('custom'); setEndDate(d ? format(d, 'yyyy-MM-dd') : ''); }} initialFocus />
                </PopoverContent>
              </Popover>
            </div>
            <div className="flex gap-2">
              {[
                { key: 'month' as const, label: '本月' },
                { key: 'quarter' as const, label: '本季' },
                { key: 'year' as const, label: '本年' },
              ].map((item) => (
                <Button
                  key={item.key}
                  variant={rangePreset === item.key ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => applyRangePreset(item.key)}
                >
                  {item.label}
                </Button>
              ))}
            </div>
            <Button onClick={handleSearch}>
              <Search className="mr-1 h-4 w-4" />
              搜索
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Table */}
      <Card>
        <CardContent className="pt-4">
          <Table
            columns={columns}
            dataSource={data}
            loading={loading}
            rowKey="id"
            pagination={{
              current: page,
              pageSize: 20,
              total,
              showSizeChanger: false,
              showTotal: (t) => `共 ${t} 条`,
              onChange: (p) => setPage(p),
            }}
          />
        </CardContent>
      </Card>

      {/* Import Dialog */}
      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="sm:max-w-[700px]">
          <DialogHeader>
            <DialogTitle>导入账单数据</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="border-2 border-dashed rounded-lg p-8 text-center">
              <FileSpreadsheet className="mx-auto h-12 w-12 text-muted-foreground mb-3" />
              <p className="text-sm text-muted-foreground mb-2">
                支持 .xlsx / .xls 格式，兼容 AWS CSV 账单格式，表头需包含：Invoice ID、Linked Account ID、Product Code、Total Cost、Cost Before Tax、Tax Amount、Usage Quantity、Item Description 等
              </p>
              <Input type="file" accept=".xlsx,.xls,.csv" onChange={handleFileUpload} className="max-w-xs mx-auto" />
            </div>
            {importPreview.length > 0 && (
              <div>
                <p className="text-sm font-medium mb-2">预览（共 {importPreview.length} 条）</p>
                <div className="max-h-48 overflow-auto border rounded-lg">
                  <table className="w-full text-xs">
                    <thead className="bg-muted sticky top-0">
                      <tr>
                        <th className="px-2 py-1 text-left">关联账号</th>
                        <th className="px-2 py-1 text-left">产品</th>
                        <th className="px-2 py-1 text-left">费用日期</th>
                        <th className="px-2 py-1 text-right">总成本</th>
                        <th className="px-2 py-1 text-right">税前成本</th>
                        <th className="px-2 py-1 text-right">税额</th>
                        <th className="px-2 py-1 text-right">使用量</th>
                      </tr>
                    </thead>
                    <tbody>
                      {importPreview.slice(0, 10).map((row, i) => (
                        <tr key={i} className="border-t">
                          <td className="px-2 py-1">{String(row['Linked Account ID'] ?? row['linkedAccountId'] ?? row['账号ID'] ?? row['accountId'] ?? '')}</td>
                          <td className="px-2 py-1">{String(row['Product Code'] ?? row['productCode'] ?? row['资源类型'] ?? row['resourceType'] ?? '')}</td>
                          <td className="px-2 py-1">{String(row['费用日期'] ?? row['costDate'] ?? '')}</td>
                          <td className="px-2 py-1 text-right">{Number(row['Total Cost'] ?? row['totalCost'] ?? row['金额'] ?? row['amount'] ?? 0).toFixed(2)}</td>
                          <td className="px-2 py-1 text-right">{Number(row['Cost Before Tax'] ?? row['costBeforeTax'] ?? 0).toFixed(2)}</td>
                          <td className="px-2 py-1 text-right">{Number(row['Tax Amount'] ?? row['taxAmount'] ?? 0).toFixed(2)}</td>
                          <td className="px-2 py-1 text-right">{Number(row['Usage Quantity'] ?? row['usageQuantity'] ?? 0)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {importPreview.length > 10 && (
                    <p className="text-xs text-muted-foreground text-center py-1">... 还有 {importPreview.length - 10} 条</p>
                  )}
                </div>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setImportOpen(false); setImportPreview([]); }}>取消</Button>
            <Button onClick={handleImport} disabled={importPreview.length === 0 || importing}>
              {importing ? '导入中...' : '确认导入'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {/* Edit Attribution Dialog */}
      <Dialog open={!!editItem} onOpenChange={(open) => { if (!open) setEditItem(null); }}>
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle>修改成本归属</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <label className="text-sm font-medium">所属公司</label>
              <Input value={editCompany} onChange={(e) => setEditCompany(e.target.value)} placeholder="输入所属公司" />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">成本中心</label>
              <Input value={editCostCenter} onChange={(e) => setEditCostCenter(e.target.value)} placeholder="输入成本中心" />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">负责人</label>
              <Input value={editOwner ?? ''} onChange={(e) => setEditOwner(e.target.value)} placeholder="输入负责人姓名" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditItem(null)}>取消</Button>
            <Button onClick={handleSaveAttribution} disabled={saving}>
              {saving ? '保存中...' : '保存'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
