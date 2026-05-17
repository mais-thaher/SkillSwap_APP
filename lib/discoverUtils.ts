export type MatchType =
  | 'Strong Match'
  | 'Mutual Exchange'
  | 'Can Teach You'
  | 'Needs Your Skill'
  | 'Suggested';

const intersection = (a: string[], b: string[]) => {
  const normalizedB = b.map((item) => item.toLowerCase());
  return a.filter((item) => normalizedB.includes(item.toLowerCase()));
};

export const getSkillNames = (skills: { skills?: { name: string } | null }[]) =>
  Array.from(new Set(skills.map((s) => s.skills?.name).filter((n): n is string => Boolean(n))));

export const formatAvailability = (value: string | null | undefined) => {
  const labels: Record<string, string> = {
    weekdays: 'Weekdays',
    weekends: 'Weekends',
    evenings: 'Evenings',
    flexible: 'Flexible',
  };
  return labels[value || ''] || 'Flexible';
};

export const getRank = (points: number) => {
  if (points >= 3000) return 'Platinum';
  if (points >= 1500) return 'Gold';
  if (points >= 500) return 'Silver';
  return 'Bronze';
};

export const calculateMatch = ({
  myOffered,
  myWanted,
  theirOffered,
  theirWanted,
  myLanguages,
  theirLanguages,
  myAvailability,
  theirAvailability,
  rating,
  profileCompleted,
}: {
  myOffered: string[];
  myWanted: string[];
  theirOffered: string[];
  theirWanted: string[];
  myLanguages: string[];
  theirLanguages: string[];
  myAvailability: string;
  theirAvailability: string;
  rating: number;
  profileCompleted: boolean;
}) => {
  let score = 0;
  const reasons: string[] = [];
  const canTeachMe = intersection(myWanted, theirOffered);
  const needsMySkills = intersection(myOffered, theirWanted);
  const sharedLanguages = intersection(myLanguages, theirLanguages);

  if (canTeachMe.length > 0) {
    score += 35;
    reasons.push(`Offers ${canTeachMe.slice(0, 2).join(', ')}.`);
  }
  if (needsMySkills.length > 0) {
    score += 35;
    reasons.push(`Wants ${needsMySkills.slice(0, 2).join(', ')}.`);
  }
  if (sharedLanguages.length > 0) {
    score += 10;
    reasons.push(`Shares language: ${sharedLanguages[0]}.`);
  }
  if (myAvailability === theirAvailability) {
    score += 8;
    reasons.push('Schedule matches.');
  }
  if (rating >= 4) score += 5;
  if (profileCompleted) score += 7;

  let type: MatchType = 'Suggested';
  if (canTeachMe.length > 0 && needsMySkills.length > 0) {
    type = score >= 80 ? 'Strong Match' : 'Mutual Exchange';
  } else if (canTeachMe.length > 0) type = 'Can Teach You';
  else if (needsMySkills.length > 0) type = 'Needs Your Skill';

  return { score, type, reasons };
};

export const getMatchColors = (matchType: MatchType) => {
  const map: Record<MatchType, { bg: string; text: string }> = {
    'Strong Match': { bg: '#f5f3ff', text: '#6d28d9' },
    'Mutual Exchange': { bg: '#ecfdf5', text: '#047857' },
    'Can Teach You': { bg: '#eff6ff', text: '#1d4ed8' },
    'Needs Your Skill': { bg: '#fffbeb', text: '#b45309' },
    Suggested: { bg: '#f1f5f9', text: '#334155' },
  };
  return map[matchType];
};

export const buildSkillCards = (
  userSkills: {
    type: 'offer' | 'learn';
    skills?: { name: string; category: string | null } | null;
  }[]
) => {
  const map = new Map<
    string,
    { name: string; category: string; offeredBy: number; wantedBy: number; tags: Set<string> }
  >();

  userSkills.forEach((item) => {
    const name = item.skills?.name;
    if (!name) return;
    const existing = map.get(name) ?? {
      name,
      category: item.skills?.category || 'General',
      offeredBy: 0,
      wantedBy: 0,
      tags: new Set<string>(),
    };
    if (item.type === 'offer') existing.offeredBy += 1;
    if (item.type === 'learn') existing.wantedBy += 1;
    existing.tags.add(item.skills?.category || 'General');
    map.set(name, existing);
  });

  return Array.from(map.values())
    .map((item) => ({
      name: item.name,
      category: item.category,
      offeredBy: item.offeredBy,
      wantedBy: item.wantedBy,
      tags: Array.from(item.tags),
      score: Math.min(95, 10 + item.offeredBy * 5 + item.wantedBy * 3),
    }))
    .sort((a, b) => b.score - a.score);
};
