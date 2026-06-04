import React, { useState, useRef, useCallback } from 'react';
import { Card, CardContent } from '@client/src/components/ui/card';
import { Button } from '@client/src/components/ui/button';
import { MessageSquare, Send, Sparkles, Loader2, Trash2 } from 'lucide-react';
import { logger } from '@lark-apaas/client-toolkit/logger';
import { askComplianceQuestion } from '@/api/dashboard';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  source?: 'doubao' | 'plugin' | 'local_rules';
}

const SUGGESTED_QUESTIONS = [
  '车联网企业需要满足哪些数据安全合规要求？',
  '自动驾驶地图测绘资质如何申请？',
  '汽车数据出境需要哪些审批流程？',
  '地理信息数据存储有哪些合规要求？',
];

const ComplianceQASection: React.FC = () => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const abortRef = useRef(false);

  const handleSubmit = useCallback(async (question?: string) => {
    const q = (question ?? input).trim();
    if (!q || streaming) return;

    setInput('');
    setMessages((prev) => [...prev, { role: 'user', content: q }]);
    setStreaming(true);
    abortRef.current = false;

    setMessages((prev) => [...prev, { role: 'assistant', content: '' }]);

    try {
      const result = await askComplianceQuestion(q);
      if (abortRef.current) return;
      setMessages((prev) => {
        const updated = [...prev];
        updated[updated.length - 1] = { role: 'assistant', content: result.content, source: result.source };
        return updated;
      });
    } catch (err) {
      logger.error('Compliance QA stream error', err);
      setMessages((prev) => {
        const updated = [...prev];
        updated[updated.length - 1] = {
          role: 'assistant',
          content: '抱歉，AI 问答服务暂时不可用，请稍后再试。',
        };
        return updated;
      });
    } finally {
      setStreaming(false);
    }
  }, [input, streaming]);

  const handleClear = () => {
    abortRef.current = true;
    setMessages([]);
    setStreaming(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  return (
    <Card className="flex flex-col">
      <CardContent className="pt-4 flex flex-col flex-1">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-1.5">
            <Sparkles className="size-3.5 text-primary" />
            <h3 className="text-sm font-semibold">AI合规问答</h3>
          </div>
          {messages.length > 0 && (
            <Button variant="ghost" size="sm" className="size-6 p-0" onClick={handleClear}>
              <Trash2 className="size-3 text-muted-foreground" />
            </Button>
          )}
        </div>
        <p className="text-[10px] text-muted-foreground mb-3">车联网·自动驾驶·地理信息·网络安全</p>

        <div className="flex-1 flex flex-col gap-2 overflow-y-auto min-h-0" style={{ maxHeight: 320 }}>
          {messages.length === 0 ? (
            <div className="flex flex-col gap-1.5 mt-1">
              {SUGGESTED_QUESTIONS.map((q) => (
                <button
                  key={q}
                  onClick={() => handleSubmit(q)}
                  className="text-left text-[11px] text-muted-foreground hover:text-primary hover:bg-accent/30 px-2 py-1.5 rounded transition-colors truncate"
                >
                  {q}
                </button>
              ))}
            </div>
          ) : (
            messages.map((msg, idx) => (
              <div
                key={idx}
                className={`flex gap-2 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                {msg.role === 'assistant' && (
                  <div className="flex size-5 shrink-0 items-center justify-center rounded bg-primary/10 mt-0.5">
                    <MessageSquare className="size-3 text-primary" />
                  </div>
                )}
                <div
                  className={`max-w-[85%] rounded-lg px-2.5 py-1.5 text-xs leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted/50 text-foreground'
                  }`}
                >
                  {msg.role === 'assistant' && msg.content === '' && streaming ? (
                    <div className="flex items-center gap-1.5">
                      <Loader2 className="size-3 animate-spin" />
                      <span className="text-muted-foreground">思考中...</span>
                    </div>
                  ) : msg.role === 'assistant' ? (
                    <div>
                      {msg.source && (
                        <div className="mb-1 text-[10px] text-muted-foreground">
                          来源：{msg.source === 'doubao' ? '豆包模型' : msg.source === 'plugin' ? '平台插件' : '本地规则兜底'}
                        </div>
                      )}
                      <div className="whitespace-pre-wrap">{msg.content}</div>
                    </div>
                  ) : (
                    msg.content
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        <div className="flex gap-1.5 mt-3">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="输入合规问题..."
            disabled={streaming}
            className="flex-1 text-xs px-2.5 py-1.5 rounded border border-border/50 bg-background focus:outline-none focus:ring-1 focus:ring-primary/30 disabled:opacity-50"
          />
          <Button
            size="sm"
            className="size-7 p-0"
            disabled={streaming || !input.trim()}
            onClick={() => handleSubmit()}
          >
            <Send className="size-3" />
          </Button>
        </div>
      </CardContent>
    </Card>
  );
};

export default ComplianceQASection;
