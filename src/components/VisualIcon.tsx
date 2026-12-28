import React from 'react';
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Bell,
  BookOpen,
  Cpu,
  ExternalLink,
  Globe,
  Home,
  Images,
  Layers,
  LayoutGrid,
  Mail,
  Rocket,
  Search,
  Shield,
  Sparkles,
  Wrench,
} from 'lucide-react';
import type { VisualIconName } from '../lib/visualConfig';

interface VisualIconProps {
  name: VisualIconName | undefined;
  className?: string;
}

export const VisualIcon: React.FC<VisualIconProps> = ({ name, className = 'h-4 w-4' }) => {
  switch (name) {
    case 'arrow-right':
      return <ArrowRight className={className} />;
    case 'arrow-up-right':
      return <ArrowUpRight className={className} />;
    case 'rocket':
      return <Rocket className={className} />;
    case 'images':
      return <Images className={className} />;
    case 'search':
      return <Search className={className} />;
    case 'mail':
      return <Mail className={className} />;
    case 'cpu':
      return <Cpu className={className} />;
    case 'wrench':
      return <Wrench className={className} />;
    case 'layers':
      return <Layers className={className} />;
    case 'book-open':
      return <BookOpen className={className} />;
    case 'shield':
      return <Shield className={className} />;
    case 'activity':
      return <Activity className={className} />;
    case 'globe':
      return <Globe className={className} />;
    case 'external-link':
      return <ExternalLink className={className} />;
    case 'home':
      return <Home className={className} />;
    case 'grid':
      return <LayoutGrid className={className} />;
    case 'bell':
      return <Bell className={className} />;
    case 'sparkles':
      return <Sparkles className={className} />;
    case 'none':
    default:
      return null;
  }
};
