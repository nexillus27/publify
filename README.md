# Publify

Generate a week of unique social-media posts (image + caption + hashtags) for each client.

1. `cp .env.example .env` and set `OPENAI_API_KEY`
2. `npm start` -> http://localhost:3000 (change `PORT` in `.env` if busy)
3. Add a client (name, logo, sector, description, colours), add products/services, then **Generate week**.

GPT writes the copy per day (advice, showcase, recommendation, promo, engagement, inspiration, story) and
`gpt-image-1` makes the background art. The final design is composed in the browser from 10 Canva-style
layouts (`public/templates.js`) with brand logo/colours, and exported as 1080x1080 PNG.
