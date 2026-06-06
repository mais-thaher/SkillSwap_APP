import { supabase } from '../supabase/client';

export interface AiDiscoverCandidate {
  id: string;
  itemType?: 'user' | 'post';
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
  matchType: string;
  reasons: string[];
  content?: string;
  postType?: string;
  skillTags?: string[];
}

export interface AiDiscoverCurrentUser {
  id: string;
  plan?: string;
  profileCompleted?: boolean;
  rating?: number;
  sessions?: number;
  skillsOffered?: string[];
  skillsWanted?: string[];
  languages?: string[];
  availability?: string;
  headline?: string;
  bio?: string;
}

export interface AiDiscoverResult {
  id: string;
  score: number;
  semanticScore: number;
  reasons: string[];
}

export interface AiDiscoverSettings {
  is_enabled: boolean;
  allowed_plan: 'free' | 'premium';
  require_completed_profile: boolean;
  min_rating: number;
  min_completed_sessions: number;
  max_candidates: number;
  max_results: number;
  daily_search_limit: number;
  search_credit_renewal: 'daily' | 'weekly' | 'monthly';
  ai_weight: number;
  model_name: string;
}

const fallbackSettings: AiDiscoverSettings = {
  is_enabled: true,
  allowed_plan: 'premium',
  require_completed_profile: true,
  min_rating: 0,
  min_completed_sessions: 0,
  max_candidates: 40,
  max_results: 20,
  daily_search_limit: 20,
  search_credit_renewal: 'daily',
  ai_weight: 65,
  model_name: 'ibm-granite/granite-embedding-97m-multilingual-r2',
};

export const aiDiscoverAPI = {
  async getUsageSummary(userId: string) {
    const settings = await loadAiSettings();
    const periodStart = getCreditPeriodStart(settings.search_credit_renewal);
    const { count } = await supabase
      .from('ai_search_events')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .gte('created_at', periodStart.toISOString());

    const used = Number(count ?? 0);
    const limit = Number(settings.daily_search_limit ?? 0);

    return {
      settings,
      used,
      limit,
      remaining: limit > 0 ? Math.max(0, limit - used) : null,
      renewal: settings.search_credit_renewal,
      renewsAt: getCreditRenewalDate(settings.search_credit_renewal),
    };
  },

  async search({
    query,
    currentUser,
    candidates,
  }: {
    query: string;
    currentUser: AiDiscoverCurrentUser;
    candidates: AiDiscoverCandidate[];
  }) {
    const startedAt = Date.now();
    const normalizedQuery = query.trim() || 'Find my best skill exchange matches from my full profile.';
    const settings = await loadAiSettings();

    try {
      validateAiSearch({
        settings,
        currentUser,
        query: normalizedQuery,
      });

      await enforceDailyLimit({
        userId: currentUser.id,
        limit: settings.daily_search_limit,
        renewal: settings.search_credit_renewal,
      });

      // Run matching on client side using HF API
      const result = await handleClientAiDiscoverSearch({
        query: normalizedQuery,
        currentUser,
        candidates,
        settings,
      });

      await logAiSearchEvent({
        userId: currentUser.id,
        query: normalizedQuery,
        candidateCount: candidates.length,
        resultCount: result.results?.length ?? 0,
        status: 'success',
        modelName: result.model ?? settings.model_name,
        latencyMs: Date.now() - startedAt,
      });

      return {
        data: {
          results: result.results ?? [],
          model: result.model,
        },
        error: null,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'AI_SEARCH_FAILED';

      await logAiSearchEvent({
        userId: currentUser.id,
        query: normalizedQuery,
        candidateCount: candidates.length,
        resultCount: 0,
        status: 'error',
        errorMessage: message,
        modelName: settings.model_name,
        latencyMs: Date.now() - startedAt,
      });

      return {
        data: null,
        error: new Error(message),
      };
    }
  },
};

const loadAiSettings = async (): Promise<AiDiscoverSettings> => {
  const { data } = await supabase
    .from('ai_feature_settings')
    .select('*')
    .eq('feature_key', 'discover_ai_search')
    .maybeSingle();

  return {
    ...fallbackSettings,
    ...(data ?? {}),
  } as AiDiscoverSettings;
};

const validateAiSearch = ({
  settings,
  currentUser,
  query,
}: {
  settings: AiDiscoverSettings;
  currentUser: AiDiscoverCurrentUser;
  query: string;
}) => {
  if (!settings.is_enabled) throw new Error('AI_SEARCH_DISABLED');
  if (settings.allowed_plan === 'premium' && currentUser.plan !== 'premium') {
    throw new Error('AI_SEARCH_PREMIUM_REQUIRED');
  }
  if (settings.require_completed_profile && !currentUser.profileCompleted) {
    throw new Error('AI_SEARCH_PROFILE_REQUIRED');
  }
  if (Number(currentUser.rating ?? 0) < Number(settings.min_rating ?? 0)) {
    throw new Error('AI_SEARCH_RATING_REQUIRED');
  }
  if (Number(currentUser.sessions ?? 0) < Number(settings.min_completed_sessions ?? 0)) {
    throw new Error('AI_SEARCH_SESSIONS_REQUIRED');
  }
};

const enforceDailyLimit = async ({
  userId,
  limit,
  renewal,
}: {
  userId: string;
  limit: number;
  renewal: AiDiscoverSettings['search_credit_renewal'];
}) => {
  if (!limit || limit <= 0) return;

  const periodStart = getCreditPeriodStart(renewal);

  const { count } = await supabase
    .from('ai_search_events')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .gte('created_at', periodStart.toISOString());

  if (Number(count ?? 0) >= limit) {
    throw new Error('AI_SEARCH_DAILY_LIMIT_REACHED');
  }
};

const getCreditPeriodStart = (renewal: AiDiscoverSettings['search_credit_renewal']) => {
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);

  if (renewal === 'weekly') {
    const day = start.getUTCDay();
    const daysSinceMonday = day === 0 ? 6 : day - 1;
    start.setUTCDate(start.getUTCDate() - daysSinceMonday);
  }

  if (renewal === 'monthly') {
    start.setUTCDate(1);
  }

  return start;
};

const getCreditRenewalDate = (renewal: AiDiscoverSettings['search_credit_renewal']) => {
  const next = new Date();
  next.setUTCHours(0, 0, 0, 0);

  if (renewal === 'weekly') {
    const day = next.getUTCDay();
    const daysUntilNextMonday = day === 0 ? 1 : 8 - day;
    next.setUTCDate(next.getUTCDate() + daysUntilNextMonday);
    return next.toISOString();
  }

  if (renewal === 'monthly') {
    next.setUTCMonth(next.getUTCMonth() + 1, 1);
    return next.toISOString();
  }

  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString();
};

const logAiSearchEvent = async ({
  userId,
  query,
  candidateCount,
  resultCount,
  status,
  errorMessage,
  modelName,
  latencyMs,
}: {
  userId: string;
  query: string;
  candidateCount: number;
  resultCount: number;
  status: 'success' | 'error';
  errorMessage?: string;
  modelName?: string;
  latencyMs: number;
}) => {
  await supabase.from('ai_search_events').insert({
    user_id: userId,
    query,
    candidate_count: candidateCount,
    result_count: resultCount,
    status,
    error_message: errorMessage ?? null,
    model_name: modelName ?? null,
    latency_ms: latencyMs,
  });
};

// --- Client-Side Embedding & Ranking Code ported from server/aiDiscoverSearch.js ---

async function handleClientAiDiscoverSearch({
  query,
  currentUser,
  candidates,
  settings,
}: {
  query: string;
  currentUser: AiDiscoverCurrentUser;
  candidates: AiDiscoverCandidate[];
  settings: AiDiscoverSettings;
}) {
  const huggingFaceKey =
    process.env.EXPO_PUBLIC_skills_ai ||
    process.env.EXPO_PUBLIC_HUGGINGFACE_API_KEY ||
    process.env.EXPO_PUBLIC_HF_TOKEN ||
    '';

  const modelName = settings.model_name || 'ibm-granite/granite-embedding-97m-multilingual-r2';
  const effectiveQuery = query || 'Find my best skill exchange matches from my full profile.';

  if (!huggingFaceKey) {
    throw new Error('SKILLS_AI_TOKEN_MISSING');
  }

  const preparedCandidates = candidates
    .slice(0, Number(settings.max_candidates ?? 40))
    .map((candidate) => ({
      ...candidate,
      text: buildCandidateText(candidate),
    }));

  if (preparedCandidates.length === 0) {
    return { results: [], model: modelName };
  }

  const queryText = buildQueryText(effectiveQuery, currentUser);
  const inputs = [queryText, ...preparedCandidates.map((candidate) => candidate.text)];

  const vectors = await embedTexts({
    apiKey: huggingFaceKey,
    model: modelName,
    inputs,
  });

  const [queryVector, ...candidateVectors] = vectors;
  const minimumScore = Number(settings.ai_weight ?? 65);

  const results = preparedCandidates
    .map((candidate, index) => {
      const semanticScore = cosineSimilarity(queryVector, candidateVectors[index]);
      const reasons = buildReasons(candidate, currentUser, effectiveQuery);
      const signalScore = calculateSignalScore(candidate, currentUser);
      const finalScore = semanticScore * 0.7 + signalScore * 0.3;

      return {
        id: candidate.id,
        score: Math.round(finalScore * 100),
        semanticScore: Math.round(semanticScore * 100),
        signalScore,
        reasons,
      };
    })
    .filter((result) => result.reasons.length > 0 && result.signalScore >= 0.08 && result.score >= minimumScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, Number(settings.max_results ?? 20))
    .map(({ signalScore, ...result }) => result);

  return {
    results,
    model: modelName,
  };
}

async function embedTexts({
  apiKey,
  model,
  inputs,
}: {
  apiKey: string;
  model: string;
  inputs: string[];
}): Promise<number[][]> {
  const endpoints = [
    `https://router.huggingface.co/hf-inference/models/${model}/pipeline/feature-extraction`,
    `https://api-inference.huggingface.co/pipeline/feature-extraction/${model}`,
  ];
  let lastError = 'AI_PROVIDER_CONNECTION_FAILED';

  for (const endpoint of endpoints) {
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          inputs,
          options: { wait_for_model: true },
        }),
      });

      if (!response.ok) {
        const errorText = await response.text().catch(() => '');
        lastError = getProviderError(response.status, errorText);
        continue;
      }

      const payload = await response.json();
      return normalizeEmbeddings(payload);
    } catch (error) {
      lastError = error instanceof Error ? error.message : 'AI_PROVIDER_CONNECTION_FAILED';
    }
  }

  throw new Error(lastError);
}

function getProviderError(status: number, body: string) {
  if (status === 401 || status === 403) return 'AI_TOKEN_NOT_ALLOWED';
  if (status === 404) return 'AI_MODEL_NOT_AVAILABLE';
  if (status === 429) return 'AI_RATE_LIMIT_REACHED';
  if (status >= 500) return 'AI_PROVIDER_TEMPORARILY_UNAVAILABLE';

  try {
    const parsed = JSON.parse(body);
    if (parsed?.error) return `AI_PROVIDER_ERROR: ${parsed.error}`;
  } catch {
    // Keep generic status
  }

  return `AI_PROVIDER_HTTP_${status}`;
}

function normalizeEmbeddings(payload: any): number[][] {
  if (!Array.isArray(payload)) throw new Error('INVALID_EMBEDDING_RESPONSE');

  if (payload.every((item) => typeof item === 'number')) {
    return [payload];
  }

  return payload.map((item) => {
    if (!Array.isArray(item)) throw new Error('INVALID_EMBEDDING_ITEM');
    if (item.every((value) => typeof value === 'number')) return item;

    const tokenVectors = item as number[][];
    const width = tokenVectors[0]?.length ?? 0;
    if (!width) throw new Error('INVALID_TOKEN_EMBEDDING');

    return Array.from({ length: width }, (_, column) => {
      const total = tokenVectors.reduce((sum, row) => sum + Number(row[column] ?? 0), 0);
      return total / tokenVectors.length;
    });
  });
}

function cosineSimilarity(a: number[], b: number[]) {
  let dot = 0;
  let aMagnitude = 0;
  let bMagnitude = 0;

  for (let index = 0; index < Math.min(a.length, b.length); index += 1) {
    dot += a[index] * b[index];
    aMagnitude += a[index] * a[index];
    bMagnitude += b[index] * b[index];
  }

  if (!aMagnitude || !bMagnitude) return 0;
  return clamp((dot / (Math.sqrt(aMagnitude) * Math.sqrt(bMagnitude)) + 1) / 2, 0, 1);
}

function buildQueryText(query: string, currentUser: AiDiscoverCurrentUser) {
  return [
    `Search intent: ${query}`,
    `My headline: ${currentUser.headline ?? ''}`,
    `My bio: ${currentUser.bio ?? ''}`,
    `I offer: ${(currentUser.skillsOffered ?? []).join(', ')}`,
    `I want to learn: ${(currentUser.skillsWanted ?? []).join(', ')}`,
    `My languages: ${(currentUser.languages ?? []).join(', ')}`,
    `My availability: ${currentUser.availability ?? ''}`,
  ].join('\n');
}

function buildCandidateText(candidate: AiDiscoverCandidate) {
  if (candidate.itemType === 'post') {
    return [
      `Type: Community post`,
      `Author: ${candidate.name}`,
      `Post type: ${candidate.postType ?? ''}`,
      `Content: ${candidate.content ?? candidate.bio ?? ''}`,
      `Skill tags: ${(candidate.skillTags ?? []).join(', ')}`,
      `Author headline: ${candidate.headline}`,
      `Author offers: ${(candidate.skillsOffered ?? []).join(', ')}`,
      `Author wants to learn: ${(candidate.skillsWanted ?? []).join(', ')}`,
    ].join('\n');
  }

  return [
    `Name: ${candidate.name}`,
    `Headline: ${candidate.headline}`,
    `Bio: ${candidate.bio}`,
    `Offers: ${(candidate.skillsOffered ?? []).join(', ')}`,
    `Wants to learn: ${(candidate.skillsWanted ?? []).join(', ')}`,
    `Languages: ${(candidate.languages ?? []).join(', ')}`,
    `Availability: ${candidate.availability}`,
    `Rating: ${candidate.rating} from ${candidate.reviews} reviews`,
    `Sessions: ${candidate.sessions}`,
  ].join('\n');
}

function buildReasons(
  candidate: AiDiscoverCandidate,
  currentUser: AiDiscoverCurrentUser,
  query: string
) {
  const reasons = new Set<string>();
  const offered = (candidate.skillsOffered ?? []).map((skill) => skill.toLowerCase());
  const wanted = (candidate.skillsWanted ?? []).map((skill) => skill.toLowerCase());
  const currentWanted = (currentUser.skillsWanted ?? []).map((skill) => skill.toLowerCase());
  const currentOffered = (currentUser.skillsOffered ?? []).map((skill) => skill.toLowerCase());
  const candidateLanguages = candidate.languages ?? [];
  const currentLanguages = currentUser.languages ?? [];

  if (candidate.itemType === 'post') {
    const tags = candidate.skillTags ?? [];
    for (const tag of tags) {
      const normalizedTag = tag.toLowerCase();
      if (currentWanted.some((skill) => normalizedTag.includes(skill) || skill.includes(normalizedTag))) {
        reasons.add(`Mentions ${tag} you want to learn`);
      }
      if (currentOffered.some((skill) => normalizedTag.includes(skill) || skill.includes(normalizedTag))) {
        reasons.add(`Matches your ${tag} skill`);
      }
    }

    const content = `${candidate.content ?? ''} ${candidate.bio ?? ''}`.toLowerCase();
    for (const skill of currentWanted) {
      if (skill && content.includes(skill)) reasons.add(`Discusses ${skill}`);
    }
    for (const skill of currentOffered) {
      if (skill && content.includes(skill)) reasons.add(`May need your ${skill}`);
    }

    return Array.from(reasons).slice(0, 4);
  }

  for (const skill of currentUser.skillsWanted ?? []) {
    if (offered.includes(skill.toLowerCase())) reasons.add(`Can teach ${skill}`);
  }

  for (const skill of currentUser.skillsOffered ?? []) {
    if (wanted.includes(skill.toLowerCase())) reasons.add(`Needs your ${skill}`);
  }

  if (reasons.size === 0) return [];

  if (currentLanguages.some((language) => candidateLanguages.includes(language))) {
    reasons.add('Shares a language with you');
  }

  if (Number(candidate.rating ?? 0) >= 4) reasons.add('Strong rating history');

  return Array.from(reasons).slice(0, 4);
}

function calculateSignalScore(candidate: AiDiscoverCandidate, currentUser: AiDiscoverCurrentUser) {
  const currentWanted = normalizeList(currentUser.skillsWanted);
  const currentOffered = normalizeList(currentUser.skillsOffered);
  const candidateOffered = normalizeList(candidate.skillsOffered);
  const candidateWanted = normalizeList(candidate.skillsWanted);
  const candidateTags = normalizeList(candidate.skillTags);
  const candidateText = `${candidate.content ?? ''} ${candidate.bio ?? ''} ${candidate.headline ?? ''}`.toLowerCase();

  let score = 0;

  const canTeachMe = countSoftMatches(currentWanted, candidateOffered);
  const needsMySkills = countSoftMatches(currentOffered, candidateWanted);
  const sharedTopics =
    candidate.itemType === 'post'
      ? countSoftMatches([...currentWanted, ...currentOffered], candidateTags) +
        countTextMatches([...currentWanted, ...currentOffered], candidateText)
      : countSoftMatches(currentWanted, candidateWanted);

  if (canTeachMe > 0) score += Math.min(0.38, canTeachMe * 0.19);
  if (needsMySkills > 0) score += Math.min(0.34, needsMySkills * 0.17);
  if (canTeachMe > 0 && needsMySkills > 0) score += 0.14;
  if (sharedTopics > 0) score += Math.min(0.24, sharedTopics * 0.08);

  const currentLanguages = currentUser.languages ?? [];
  const candidateLanguages = candidate.languages ?? [];
  if (currentLanguages.some((language) => candidateLanguages.includes(language))) score += 0.04;

  if (currentUser.availability && candidate.availability === currentUser.availability) score += 0.03;
  if (Number(candidate.rating ?? 0) >= 4) score += 0.03;
  if (Number(candidate.sessions ?? 0) >= 3) score += 0.02;

  return clamp(score, 0, 1);
}

function normalizeList(values: string[] = []) {
  return values.map((value) => String(value).trim().toLowerCase()).filter(Boolean);
}

function countSoftMatches(source: string[], target: string[]) {
  const matches = new Set<string>();

  for (const left of source) {
    for (const right of target) {
      if (left === right || left.includes(right) || right.includes(left)) {
        matches.add(`${left}:${right}`);
      }
    }
  }

  return matches.size;
}

function countTextMatches(skills: string[], text: string) {
  return skills.filter((skill) => text.includes(skill)).length;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}
