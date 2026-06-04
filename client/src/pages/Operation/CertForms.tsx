import React from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { logger } from '@lark-apaas/client-toolkit/logger';
import { UserSelect } from '@client/src/components/business-ui/user-select';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@client/src/components/ui/dialog';
import { Button } from '@client/src/components/ui/button';
import { Input } from '@client/src/components/ui/input';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@client/src/components/ui/form';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@client/src/components/ui/select';
import { Calendar } from '@client/src/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@client/src/components/ui/popover';
import { CalendarIcon, Send } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import {
  createContractCertificate,
  updateReminderConfig,
  sendTestReminder,
} from '@client/src/api/platform';
import type { ContractCertificateItem } from '@shared/api.interface';

const createSchema = z.object({
  type: z.string().min(1, '请选择类型'),
  name: z.string().min(1, '请输入名称'),
  expireDate: z.date({ required_error: '请选择到期日' }),
  remindDays: z.coerce.number().min(1, '提醒天数至少1天').default(30),
  receiverUsers: z.array(z.string()).min(1, '请选择接收人'),
});
type CreateFormData = z.infer<typeof createSchema>;

const reminderSchema = z.object({
  remindDays: z.coerce.number().min(1, '提醒天数至少1天'),
  receiverUsers: z.array(z.string()).min(1, '请选择接收人'),
});
type ReminderFormData = z.infer<typeof reminderSchema>;

interface CertFormsProps {
  createOpen: boolean;
  setCreateOpen: (v: boolean) => void;
  onCreated: () => void;
  reminderOpen: boolean;
  setReminderOpen: (v: boolean) => void;
  editingCert: ContractCertificateItem | null;
  onReminderSaved: () => void;
}

const CertForms: React.FC<CertFormsProps> = ({
  createOpen,
  setCreateOpen,
  onCreated,
  reminderOpen,
  setReminderOpen,
  editingCert,
  onReminderSaved,
}) => {
  const createForm = useForm<CreateFormData>({
    resolver: zodResolver(createSchema),
    defaultValues: { type: '', name: '', remindDays: 30, receiverUsers: [] },
  });

  const reminderForm = useForm<ReminderFormData>({
    resolver: zodResolver(reminderSchema),
    defaultValues: { remindDays: 30, receiverUsers: [] },
  });

  const handleCreate = async (data: CreateFormData) => {
    try {
      await createContractCertificate({
        type: data.type,
        name: data.name,
        expireDate: data.expireDate.toISOString(),
        remindDays: data.remindDays,
        receiverUsers: data.receiverUsers,
      });
      setCreateOpen(false);
      createForm.reset();
      onCreated();
    } catch (err) {
      logger.error('创建合同证书失败', err);
    }
  };

  const handleReminderSave = async (data: ReminderFormData) => {
    if (!editingCert) return;
    try {
      await updateReminderConfig(editingCert.id, {
        remindDays: data.remindDays,
        receiverUsers: data.receiverUsers,
      });
      setReminderOpen(false);
      onReminderSaved();
    } catch (err) {
      logger.error('更新提醒配置失败', err);
    }
  };

  const [testingNotify, setTestingNotify] = React.useState(false);

  const handleTestNotify = async () => {
    if (!editingCert) return;
    const receiverUsers = reminderForm.getValues('receiverUsers');
    if (!receiverUsers || receiverUsers.length === 0) {
      reminderForm.setError('receiverUsers', { message: '请先选择接收人再测试' });
      return;
    }
    setTestingNotify(true);
    try {
      const result = await sendTestReminder(editingCert.id);
      if (result?.success) {
        toast.success('测试通知已发送，请检查接收人是否收到飞书消息');
      } else {
        toast.error('测试通知发送失败，请检查配置');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '发送失败';
      toast.error(`测试通知发送失败：${msg}`);
    } finally {
      setTestingNotify(false);
    }
  };

  React.useEffect(() => {
    if (editingCert) {
      reminderForm.reset({
        remindDays: editingCert.remindDays,
        receiverUsers: editingCert.receiverUsers,
      });
    }
  }, [editingCert, reminderForm]);

  return (
    <>
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>录入合同/证书</DialogTitle>
          </DialogHeader>
          <Form {...createForm}>
            <form
              onSubmit={createForm.handleSubmit(handleCreate)}
              className="space-y-4"
            >
              <div className="flex flex-wrap gap-4">
                <FormField
                  control={createForm.control}
                  name="type"
                  render={({ field }) => (
                    <FormItem className="flex-1">
                      <FormLabel>
                        类型 <span className="text-destructive">*</span>
                      </FormLabel>
                      <Select
                        onValueChange={field.onChange}
                        defaultValue={field.value}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="请选择" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="contract">合同</SelectItem>
                          <SelectItem value="certificate">证书</SelectItem>
                          <SelectItem value="compliance_cert">合规证书</SelectItem>
                          <SelectItem value="license">许可证</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={createForm.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem className="flex-1">
                      <FormLabel>
                        名称 <span className="text-destructive">*</span>
                      </FormLabel>
                      <FormControl>
                        <Input placeholder="请输入名称" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <FormField
                control={createForm.control}
                name="expireDate"
                render={({ field }) => (
                  <FormItem className="flex flex-col">
                    <FormLabel>
                      到期日 <span className="text-destructive">*</span>
                    </FormLabel>
                    <Popover>
                      <PopoverTrigger asChild>
                        <FormControl>
                          <Button
                            variant="outline"
                            className={cn(
                              'w-full pl-3 text-left font-normal',
                              !field.value && 'text-muted-foreground',
                            )}
                          >
                            {field.value ? (
                              format(field.value, 'yyyy-MM-dd')
                            ) : (
                              <span>选择日期</span>
                            )}
                            <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                          </Button>
                        </FormControl>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0" align="start">
                        <Calendar
                          mode="single"
                          selected={field.value}
                          onSelect={field.onChange}
                          initialFocus
                        />
                      </PopoverContent>
                    </Popover>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={createForm.control}
                name="remindDays"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>提醒天数</FormLabel>
                    <FormControl>
                      <Input type="number" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={createForm.control}
                name="receiverUsers"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>
                      接收人 <span className="text-destructive">*</span>
                    </FormLabel>
                    <FormControl>
                      <UserSelect
                        multiple
                        value={field.value}
                        onChange={field.onChange}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setCreateOpen(false)}
                >
                  取消
                </Button>
                <Button type="submit">保存</Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <Dialog open={reminderOpen} onOpenChange={setReminderOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              配置提醒 - {editingCert?.name}
            </DialogTitle>
          </DialogHeader>
          <Form {...reminderForm}>
            <form
              onSubmit={reminderForm.handleSubmit(handleReminderSave)}
              className="space-y-4"
            >
              <FormField
                control={reminderForm.control}
                name="remindDays"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>提醒天数</FormLabel>
                    <FormControl>
                      <Input type="number" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={reminderForm.control}
                name="receiverUsers"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>
                      接收人 <span className="text-destructive">*</span>
                    </FormLabel>
                    <FormControl>
                      <UserSelect
                        multiple
                        value={field.value}
                        onChange={field.onChange}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter className="flex-row justify-between gap-2 sm:justify-between">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleTestNotify}
                  disabled={testingNotify}
                  className="gap-1.5"
                >
                  <Send className="h-4 w-4" />
                  {testingNotify ? '发送中...' : '发送测试通知'}
                </Button>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setReminderOpen(false)}
                  >
                    取消
                  </Button>
                  <Button type="submit">保存</Button>
                </div>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default CertForms;
