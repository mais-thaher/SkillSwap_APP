import type { CommunityPostType } from '@/services/api/communityPosts';

export const getInitials = (fullName: string) => {
  const parts = fullName.split(' ').filter(Boolean);
  const initials = parts.slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '');
  return initials.join('') || 'SM';
};

export const formatPostTime = (value: string) => {
  const date = new Date(value);
  return new Intl.DateTimeFormat('en', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
};

export const getPostTypeLabel = (type: CommunityPostType) => {
  if (type === 'offer') return 'Can Teach';
  if (type === 'learn') return 'Want to Learn';
  if (type === 'collab') return 'Collaboration';
  return 'General';
};

export const getPostTypeStyle = (type: CommunityPostType) => {
  switch (type) {
    case 'offer':
      return { bg: '#ecfdf5', text: '#047857', stripe: '#10b981' };
    case 'learn':
      return { bg: '#f0f9ff', text: '#0369a1', stripe: '#0ea5e9' };
    case 'collab':
      return { bg: '#f5f3ff', text: '#6d28d9', stripe: '#8b5cf6' };
    default:
      return { bg: '#f1f5f9', text: '#334155', stripe: '#64748b' };
  }
};
