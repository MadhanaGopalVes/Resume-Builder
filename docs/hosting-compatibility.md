# Hosting compatibility assessment

This is an initial assessment as of December 7, 2026, not a deployment approval. Recheck vendor terms, Next.js adapter support, and current limits before launch.

| Option | Commercial fit | Next.js fit | Cost and limits | Assessment |
| --- | --- | --- | --- | --- |
| Vercel Hobby | Not presumed eligible: Hobby is restricted to personal, non-commercial use. | First-party Next.js support. | $0 tier, but commercial use requires an eligible plan. | Do not use for this commercial product on Hobby. |
| Cloudflare Workers Free + OpenNext | Candidate only after confirming current account terms and commercial eligibility. | OpenNext supports most Next.js features, but compatibility must be checked against features actually used. | Free plan publishes 100,000 requests/day, 10 ms CPU/request, 128 MB memory, and 100 MB request bodies on Free zones. Usage-limit failures and the CPU ceiling are material. | Validate a representative production build and route workload before selecting it. Use direct-to-object-storage uploads so file bytes do not need to pass through the Worker. |
| Wrench Wise-owned hardware | No hosting subscription; still incurs power, connectivity, equipment, operations, and backup costs. | Can run the standard Next.js Node server and the separate worker locally/on the same owned host. | Capacity, uptime, network reachability, TLS, backups, and recovery depend on hardware and operations not yet inventoried. | Most controllable zero-subscription path, but requires an owned, secured, always-on host and an operations plan. |
| Static-only hosting | Usually suitable for static assets and public pages. | Does not support the complete dynamic application contract by itself. | Free tiers vary. | Could host a marketing shell, not the authenticated product/API without another backend. |

## Verification gates

Before choosing Cloudflare Workers, test the app's actual routes, server rendering, caching behavior, file-upload flow, and error handling under the free CPU/memory limits. Confirm commercial-use terms for the specific account and products. Keep hosting-specific settings in deployment configuration; do not import Cloudflare or Vercel APIs into career-domain code.

Before choosing owned hardware, inventory CPU/RAM/disk, public or tunneled reachability, power/network uptime, TLS and firewall controls, backup destination, monitoring, patching, and recovery ownership. The known hardware inventory is not enough to certify production readiness.

No provider is selected or provisioned by this document.

## Official references

- [Vercel fair-use guidelines](https://vercel.com/docs/limits/fair-use-guidelines)
- [Cloudflare Workers limits](https://developers.cloudflare.com/workers/platform/limits/)
- [Cloudflare OpenNext guide](https://developers.cloudflare.com/workers/framework-guides/web-apps/opennext/)
