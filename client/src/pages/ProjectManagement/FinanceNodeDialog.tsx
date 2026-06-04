import React, { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@client/src/components/ui/button';
import {
  Dialog,
  DialogContent,
} from '@client/src/components/ui/dialog';
import { Input } from '@client/src/components/ui/input';
import { Label } from '@client/src/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@client/src/components/ui/select';
import type { CreateFinanceNodeRequest } from '@shared/api.interface';

const financeNodeSchema = z.object({
  financeType: z.enum(['receipt', 'payment', 'manhour']),
  supplierName: z.string().optional(),
  month: z.string().optional(),
  nodeDate: z.string().optional(),
  plannedAmount: z.coerce.number().min(0).optional(),
  actualAmount: z.coerce.number().min(0).optional(),
  nodeStatus: z.enum(['pending', 'completed', 'delayed']).optional(),
  plannedHours: z.coerce.number().min(0).optional(),
  actualHours: z.coerce.number().min(0).optional(),
});

type FinanceNodeFormData = z.infer<typeof financeNodeSchema>;

interface FinanceNodeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  onSubmit: (data: CreateFinanceNodeRequest) => Promise<void>;
}

const FinanceNodeDialog: React.FC<FinanceNodeDialogProps> = ({
  open,
  onOpenChange,
  onSubmit,
}) => {
  const [submitting, setSubmitting] = useState(false);

  const form = useForm<FinanceNodeFormData>({
    resolver: zodResolver(financeNodeSchema),
    defaultValues: {
      financeType: 'receipt',
      supplierName: '',
      month: '',
      nodeDate: '',
      plannedAmount: 0,
      actualAmount: 0,
      nodeStatus: 'pending',
      plannedHours: 0,
      actualHours: 0,
    },
  });

  const financeType = form.watch('financeType');
  const isManhour = financeType === 'manhour';
  const isPayment = financeType === 'payment';

  const handleSubmit = form.handleSubmit(async (data) => {
    setSubmitting(true);
    try {
      const payload: CreateFinanceNodeRequest = { financeType: data.financeType };

      if (isManhour) {
        payload.month = data.month;
        payload.plannedHours = data.plannedHours;
        payload.actualHours = data.actualHours;
      } else {
        payload.supplierName = isPayment ? data.supplierName : undefined;
        if (data.nodeDate) {
          const plannedNodes = data.plannedAmount
            ? [{ date: data.nodeDate, amount: data.plannedAmount }]
            : [];
          const actualNodes = data.actualAmount
            ? [{ date: data.nodeDate, amount: data.actualAmount, status: data.nodeStatus ?? 'pending' }]
            : [];
          if (plannedNodes.length > 0) payload.plannedProgress = { nodes: plannedNodes };
          if (actualNodes.length > 0) payload.actualProgress = { nodes: actualNodes };
        }
      }

      await onSubmit(payload);
      onOpenChange(false);
      form.reset();
    } finally {
      setSubmitting(false);
    }
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[480px]">
        <h2 className="text-lg font-semibold mb-4">录入财务数据</h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label>数据类型 <span className="text-red-500">*</span></Label>
            <Select
              value={financeType}
              onValueChange={(v) => form.setValue('financeType', v as FinanceNodeFormData['financeType'])}
            >
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="receipt">回款</SelectItem>
                <SelectItem value="payment">付款</SelectItem>
                <SelectItem value="manhour">工时</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {isPayment && (
            <div>
              <Label>供应商名称</Label>
              <Input {...form.register('supplierName')} placeholder="请输入供应商名称" />
            </div>
          )}

          {isManhour ? (
            <>
              <div>
                <Label>月份 <span className="text-red-500">*</span></Label>
                <Input {...form.register('month')} placeholder="如 2026-05" />
              </div>
              <div className="flex gap-3">
                <div className="flex-1">
                  <Label>计划工时(h)</Label>
                  <Input type="number" {...form.register('plannedHours')} />
                </div>
                <div className="flex-1">
                  <Label>实际工时(h)</Label>
                  <Input type="number" {...form.register('actualHours')} />
                </div>
              </div>
            </>
          ) : (
            <>
              <div>
                <Label>节点日期 <span className="text-red-500">*</span></Label>
                <Input {...form.register('nodeDate')} placeholder="如 2026-06-30" />
              </div>
              <div className="flex gap-3">
                <div className="flex-1">
                  <Label>计划金额(万元)</Label>
                  <Input type="number" {...form.register('plannedAmount')} />
                </div>
                <div className="flex-1">
                  <Label>实际金额(万元)</Label>
                  <Input type="number" {...form.register('actualAmount')} />
                </div>
              </div>
              <div>
                <Label>节点状态</Label>
                <Select
                  value={form.watch('nodeStatus')}
                  onValueChange={(v) => form.setValue('nodeStatus', v as 'pending' | 'completed' | 'delayed')}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="pending">进行中</SelectItem>
                    <SelectItem value="completed">已完成</SelectItem>
                    <SelectItem value="delayed">已延期</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>取消</Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? '提交中...' : '确认录入'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default FinanceNodeDialog;
