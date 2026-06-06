export type UserPlan = 'free' | 'requested' | 'premium';

export type FeatureFlag = {
  id?: string;
  feature_key: string;
  feature_name: string;
  description?: string | null;
  category?: string;
  is_enabled: boolean;
  required_plan: UserPlan;
  disabled_message?: string | null;
  premium_message?: string | null;
  locked_value?: string | null;
};

export type FeatureAccess = {
  allowed: boolean;
  reason: string;
  featureName: string;
  premium?: boolean;
  lockedValue?: string | null;
};

export const parseLockedBoolean = (value: string | null | undefined): boolean | null => {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return null;
};

export const parseLockedNumber = (value: string | null | undefined): number | null => {
  if (value === undefined || value === null || value === '') return null;
  const parsed = Number(value);
  return Number.isNaN(parsed) ? null : parsed;
};

export const buildFeatureMap = (features: FeatureFlag[]) =>
  new Map(features.map((feature) => [feature.feature_key, feature]));

export const createCanUseFeature =
  (featureMap: Map<string, FeatureFlag>, plan?: UserPlan | null) =>
  (featureKey: string): FeatureAccess => {
    const feature = featureMap.get(featureKey);

    if (!feature) {
      return { allowed: true, reason: '', featureName: '' };
    }

    if (!feature.is_enabled) {
      return {
        allowed: false,
        reason:
          feature.disabled_message ||
          'This feature is currently disabled by the platform administrator.',
        featureName: feature.feature_name,
        lockedValue: feature.locked_value ?? null,
      };
    }

    if (feature.required_plan === 'premium' && plan !== 'premium') {
      return {
        allowed: false,
        reason: feature.premium_message || 'This option is available for Premium members only.',
        featureName: feature.feature_name,
        premium: true,
        lockedValue: feature.locked_value ?? null,
      };
    }

    return { allowed: true, reason: '', featureName: feature.feature_name, lockedValue: null };
  };

export const getLockedBoolean = (
  canUseFeature: (key: string) => FeatureAccess,
  featureKey: string,
  currentValue: boolean
) => {
  const access = canUseFeature(featureKey);
  if (access.allowed) return currentValue;
  return parseLockedBoolean(access.lockedValue) ?? currentValue;
};

export const getLockedNumber = (
  canUseFeature: (key: string) => FeatureAccess,
  featureKey: string,
  currentValue: number
) => {
  const access = canUseFeature(featureKey);
  if (access.allowed) return currentValue;
  return parseLockedNumber(access.lockedValue) ?? currentValue;
};

export const getLockedVisibility = (
  canUseFeature: (key: string) => FeatureAccess,
  currentValue: 'public' | 'restricted' | 'private'
) => {
  const allowedValues: Array<'public' | 'restricted' | 'private'> = ['public', 'restricted', 'private'];
  for (const key of ['private_profile', 'advanced_profile_visibility'] as const) {
    const access = canUseFeature(key);
    if (!access.allowed && allowedValues.includes(access.lockedValue as 'public' | 'restricted' | 'private')) {
      return access.lockedValue as 'public' | 'restricted' | 'private';
    }
  }
  return currentValue;
};
