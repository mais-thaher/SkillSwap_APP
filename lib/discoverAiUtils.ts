import type { AiDiscoverCurrentUser, AiDiscoverResult } from '@/services/api/aiDiscover';
import type { MatchType } from '@/lib/discoverUtils';

export type AiResultCard = {
  id: string;
  type: 'user' | 'post';
  title: string;
  subtitle: string;
  body: string;
  score: number;
  reasons: string[];
  summary: string;
  primaryActionLabel: string;
  userId?: string;
  authorId?: string;
};

export type DiscoverUserForAi = {
  id: string;
  name: string;
  headline: string;
  bio: string;
  languages: string[];
  availability: string;
  skillsOffered: string[];
  skillsWanted: string[];
  rating: number;
  reviews: number;
  sessions: number;
  points: number;
  matchScore: number;
  matchType: MatchType;
  reasons?: string[];
};

export type DiscoverPostForAi = {
  id: string;
  authorId: string;
  authorName: string;
  content: string;
  postType: 'offer' | 'learn' | 'general' | 'collab';
  skillTags: string[];
  matchScore: number;
  matchType: MatchType;
  reasons?: string[];
};

export const buildAiProfileIntent = (currentUser: AiDiscoverCurrentUser) => {
  return [
    'Find the best skill exchange matches for me using my full profile.',
    `I can offer: ${(currentUser.skillsOffered ?? []).join(', ') || 'not specified'}.`,
    `I want to learn: ${(currentUser.skillsWanted ?? []).join(', ') || 'not specified'}.`,
    `My languages: ${(currentUser.languages ?? []).join(', ') || 'not specified'}.`,
    `My availability: ${currentUser.availability || 'not specified'}.`,
    `My headline: ${currentUser.headline || 'not specified'}.`,
    `My bio: ${currentUser.bio || 'not specified'}.`,
  ].join(' ');
};

export const toAiDiscoverCandidate = (user: DiscoverUserForAi) => ({
  id: user.id,
  name: user.name,
  headline: user.headline,
  bio: user.bio,
  languages: user.languages,
  availability: user.availability,
  skillsOffered: user.skillsOffered,
  skillsWanted: user.skillsWanted,
  rating: user.rating,
  reviews: user.reviews,
  sessions: user.sessions,
  points: user.points,
  matchScore: user.matchScore,
  matchType: user.matchType,
  reasons: user.reasons ?? [],
});

export const toAiDiscoverPostCandidate = (post: DiscoverPostForAi) => ({
  itemType: 'post' as const,
  id: `post:${post.id}`,
  name: post.authorName,
  headline: `Community ${post.postType} post`,
  bio: post.content,
  content: post.content,
  postType: post.postType,
  skillTags: post.skillTags,
  languages: [] as string[],
  availability: '',
  skillsOffered: post.postType === 'offer' ? post.skillTags : [],
  skillsWanted: post.postType === 'learn' ? post.skillTags : [],
  rating: 0,
  reviews: 0,
  sessions: 0,
  points: 0,
  matchScore: post.matchScore,
  matchType: post.matchType,
  reasons: post.reasons ?? [],
});

export const applyAiSearchResult = (
  user: DiscoverUserForAi,
  aiResult: AiDiscoverResult | undefined
): DiscoverUserForAi => {
  if (!aiResult) return user;
  const aiReasons = aiResult.reasons.filter((reason) => !(user.reasons ?? []).includes(reason));
  return {
    ...user,
    matchScore: Math.max(user.matchScore, aiResult.score),
    reasons: [...aiReasons, ...(user.reasons ?? [])].slice(0, 5),
  };
};

export const applyAiPostSearchResult = (
  post: DiscoverPostForAi,
  aiResult: AiDiscoverResult | undefined
): DiscoverPostForAi => {
  if (!aiResult) return post;
  const aiReasons = aiResult.reasons.filter((reason) => !(post.reasons ?? []).includes(reason));
  return {
    ...post,
    matchScore: Math.max(post.matchScore, aiResult.score),
    reasons: [...aiReasons, ...(post.reasons ?? [])].slice(0, 5),
  };
};

const buildAiSummary = ({
  title,
  score,
  reasons,
  fallback,
}: {
  title: string;
  score: number;
  reasons: string[];
  fallback: string;
}) => {
  if (reasons.length === 0) return fallback;
  const reasonText = reasons.slice(0, 3).join(', ');
  return `${title} looks like a ${score}% fit because ${reasonText.toLowerCase()}. This match is prioritized from your full profile, not just a keyword search.`;
};

export const buildAiResultCards = ({
  results,
  users,
  posts,
}: {
  results: AiDiscoverResult[];
  users: DiscoverUserForAi[];
  posts: DiscoverPostForAi[];
}): AiResultCard[] => {
  const usersById = new Map(users.map((user) => [user.id, user]));
  const postsById = new Map(posts.map((post) => [post.id, post]));

  const cards: AiResultCard[] = [];

  for (const result of results) {
    if (result.id.startsWith('post:')) {
      const postId = result.id.replace('post:', '');
      const post = postsById.get(postId);
      if (!post) continue;

      cards.push({
        id: result.id,
        type: 'post',
        title: post.authorName,
        subtitle: `${post.postType} post`,
        body: post.content,
        score: result.score,
        reasons: result.reasons,
        summary: buildAiSummary({
          title: post.authorName,
          score: result.score,
          reasons: result.reasons,
          fallback:
            'This post is relevant because its topic and skill tags align with your current learning and teaching profile.',
        }),
        primaryActionLabel: 'View author',
        authorId: post.authorId,
      });
      continue;
    }

    const user = usersById.get(result.id);
    if (!user) continue;

    cards.push({
      id: result.id,
      type: 'user',
      title: user.name,
      subtitle: user.headline,
      body: user.bio,
      score: result.score,
      reasons: result.reasons,
      summary: buildAiSummary({
        title: user.name,
        score: result.score,
        reasons: result.reasons,
        fallback:
          'This profile stands out because it shares useful overlap with your skills, goals, profile context, and exchange preferences.',
      }),
      primaryActionLabel: 'View profile',
      userId: user.id,
    });
  }

  return cards.sort((a, b) => b.score - a.score);
};

export const formatRenewalFrequency = (renewal: 'daily' | 'weekly' | 'monthly') => {
  const labels = { daily: 'daily', weekly: 'weekly', monthly: 'monthly' };
  return labels[renewal];
};

export const formatRenewalDate = (value: string) => {
  const date = new Date(value);
  const today = new Date();
  const tomorrow = new Date();
  tomorrow.setDate(today.getDate() + 1);

  const sameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

  if (sameDay(date, tomorrow)) return 'Tomorrow';

  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
};

export const getAiSearchErrorMessage = (message: string) => {
  const messages: Record<string, string> = {
    SKILLS_AI_TOKEN_MISSING: 'Smart matching needs the AI token in your environment.',
    AI_PROVIDER_CONNECTION_FAILED: 'Smart matching could not reach the AI service right now.',
    AI_TOKEN_NOT_ALLOWED: 'The AI token is missing permission to call the model.',
    AI_MODEL_NOT_AVAILABLE: 'The smart matching model is not available from the provider right now.',
    AI_RATE_LIMIT_REACHED: 'The AI provider rate limit has been reached.',
    AI_PROVIDER_TEMPORARILY_UNAVAILABLE: 'The AI provider is temporarily unavailable.',
    AI_SEARCH_PREMIUM_REQUIRED: 'Smart matching is currently available for Premium users.',
    AI_SEARCH_PROFILE_REQUIRED: 'Complete your profile before using smart matching.',
    AI_SEARCH_DAILY_LIMIT_REACHED: 'You have used your smart matching credit for this period.',
    AI_SEARCH_DISABLED: 'Smart matching is currently disabled by admin settings.',
  };
  return messages[message] || 'Smart matching is unavailable, showing regular results.';
};
