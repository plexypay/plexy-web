// Cloudflare Pages Functions port of the Vercel serverless handlers in /api.
// Each endpoint forwards the request body to the Plexy Checkout API with the
// server-side API key, same as api/*.js. Secrets come from Pages env vars:
// CHECKOUT_API_KEY, MERCHANT_ACCOUNT, API_VERSION (default v2), TESTING_ENVIRONMENT (default test).

const CORS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Origin, X-Requested-With, Content-Type, Accept, X-Api-Key'
};

// endpoint -> extra fields merged before the request body (as in the original handlers)
const ENDPOINTS = {
    sessions: env => ({ merchantAccount: env.MERCHANT_ACCOUNT }),
    payments: env => ({ merchantAccount: env.MERCHANT_ACCOUNT }),
    'payments/details': env => ({ merchantAccount: env.MERCHANT_ACCOUNT }),
    paymentMethods: env => ({ merchantAccount: env.MERCHANT_ACCOUNT }),
    'paymentMethods/balance': env => ({ merchantAccount: env.MERCHANT_ACCOUNT }),
    orders: env => ({ merchantAccount: env.MERCHANT_ACCOUNT }),
    'orders/cancel': env => ({ merchantAccount: env.MERCHANT_ACCOUNT }),
    donations: env => ({ merchantAccount: env.MERCHANT_ACCOUNT, shopperInteraction: 'ContAuth' }),
    donationCampaigns: env => ({ merchantAccount: env.MERCHANT_ACCOUNT }),
    'paypal/updateOrder': () => ({})
};

function json(body, status = 200) {
    return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8' } });
}

function checkoutUrl(env) {
    const version = env.API_VERSION || 'v2';
    const target = env.TESTING_ENVIRONMENT || 'test';
    if (target === 'test') return `https://api.plexypay.com/${version}`;
    if (target === 'local') return 'http://localhost:8080/v2';
    return target;
}

export async function onRequest({ request, env, params }) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 200, headers: CORS });

    const endpoint = [].concat(params.path || []).join('/');

    if (endpoint === 'health') return new Response('OK', { status: 200, headers: CORS });

    const defaults = ENDPOINTS[endpoint];
    if (!defaults) return json({ error: 'Not Found' }, 404);

    try {
        if (!env.CHECKOUT_API_KEY) throw new Error('CHECKOUT_API_KEY environment variable is not set');

        let body = {};
        try {
            body = await request.json();
        } catch {
            body = {};
        }

        const response = await fetch(`${checkoutUrl(env)}/${endpoint}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-Api-Key': env.CHECKOUT_API_KEY },
            body: JSON.stringify({ ...defaults(env), ...body })
        });

        if (!response.ok) {
            let details;
            try {
                details = await response.json();
            } catch {
                details = undefined;
            }
            return json({ status: response.status, message: response.statusText, details }, response.status);
        }

        return json(await response.json());
    } catch (error) {
        console.error(JSON.stringify({ level: 'ERROR', endpoint, message: error.message }));
        return json({ error: 'Internal Server Error', message: error.message }, 500);
    }
}
