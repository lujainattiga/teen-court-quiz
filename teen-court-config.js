/*
 * Never put an API key or provider secret in this browser file.
 */
window.TEEN_COURT_CONFIG = {
  aiIntegration: {
    enabled: true,
    endpoint: '/api/match-role',
    privacyApproved: true,
    localTestEnabled: false,
    status: 'AI matching is enabled. Do not enter names, contact details, case details, or other personal information.'
  },
  chatIntegration: {
    enabled: true,
    endpoint: '/api/teen-court-chat',
    status: 'Teen Court chat is enabled. Do not enter names, contact details, case details, or other personal information.'
  },
  approvedRoleDescriptions: {
    youthAttorney: '',
    youthJuror: ''
  },
  analytics: {
    enabled: false,
    note: 'Optional event hooks are present but no analytics provider is connected.'
  }
};
