# Car Snap

Snap a car or motorbike (or type a UK reg) and get what it is, its age, and new and used UK prices, with mileage, year and condition controls plus AutoTrader, eBay and Gumtree links.

Everyone who uses your site uses **your** Anthropic API account, so you pay for every snap.

## Files

- `index.html`: the app
- `api/claude.js`: server function that holds your API key and calls Claude
- `vercel.json`: gives the function up to 120 seconds (price searches can be slow)

## Deploy on Vercel

1. **Get an API key.** Go to console.anthropic.com, add credit under Billing, and create a key under API Keys.
2. **Allow web search.** In the Console, turn on web search for your organisation (it's used to look up current prices and regs).
3. **Set a spend limit.** In the Console under Limits, set a monthly limit so a busy day can't surprise you.
4. **Import the repo.** At vercel.com choose Add New > Project, pick this GitHub repo, keep Framework Preset as "Other", and don't deploy yet.
5. **Add environment variables** (Settings > Environment Variables):
   - `ANTHROPIC_API_KEY`: your key (required)
   - `ACCESS_CODE`: a code people must enter before Car Snap works (recommended)
   - `HOURLY_LIMIT`: requests per visitor per hour, default 40 (optional)
   - `CLAUDE_MODEL`: defaults to `claude-sonnet-5-5` (optional)
6. **Deploy.** Open the site, tap Open camera or Take or choose photo, and enter the access code when asked.

If you change an environment variable later, redeploy for it to take effect.

## Costs

Identifying a photo is one Claude call; a valuation is a second call that may run a few web searches. Check the Usage page in the Console after a few snaps to see the real cost per car.

Prices are AI estimates, not a formal valuation.
