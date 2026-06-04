import React from 'react';
import { HelpCircle } from 'lucide-react';
import { Tooltip, TooltipTrigger, TooltipContent } from '@client/src/components/ui/tooltip';

const MetricLabel: React.FC<{ label: string; tip: string }> = ({ label, tip }) => (
  <span className="flex items-center gap-1">
    {label}
    <Tooltip>
      <TooltipTrigger asChild>
        <HelpCircle className="h-3.5 w-3.5 text-muted-foreground/50 cursor-help" />
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-[260px]">
        {tip}
      </TooltipContent>
    </Tooltip>
  </span>
);

export default MetricLabel;
