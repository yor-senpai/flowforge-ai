import React from 'react';
import {
  Bell,
  Clock,
  GitBranch,
  Globe,
  MessageSquare,
  Play,
  Send,
  Share2,
  Sparkles,
  Table,
  Wand2,
  Webhook,
  Timer
} from 'lucide-react';
import type { NodeKind } from '../types/workflow';

export const NodeIcon: React.FC<{ kind: NodeKind; className?: string }> = ({
  kind,
  className = 'w-4 h-4'
}) => {
  switch (kind) {
    case 'manual_trigger':
      return <Play className={className} />;
    case 'schedule_trigger':
      return <Clock className={className} />;
    case 'webhook_trigger':
      return <Webhook className={className} />;
    case 'ai_prompt':
      return <Sparkles className={className} />;
    case 'http_request':
      return <Globe className={className} />;
    case 'condition':
      return <GitBranch className={className} />;
    case 'transform':
      return <Wand2 className={className} />;
    case 'delay':
      return <Timer className={className} />;
    case 'telegram_send':
      return <Send className={className} />;
    case 'discord_webhook':
      return <MessageSquare className={className} />;
    case 'google_sheets':
      return <Table className={className} />;
    case 'android_intent':
      return <Share2 className={className} />;
    case 'android_notify':
      return <Bell className={className} />;
  }
};
