export const dynamic = 'force-dynamic';

export function POST() {
  const adminReady = Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);
  return Response.json({
    mode: adminReady ? 'cloud-functions' : 'limited',
    capabilities: {
      cloudFunctions: adminReady,
      adminPasswordReset: adminReady,
      paymentAutomation: 'manual',
      automaticPaymentVerification: false,
    },
    limitedFeatures: ['automaticPaymentVerification', 'paymentWebhooks'],
  });
}
