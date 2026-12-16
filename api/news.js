export default async function handler(req, res) {
  const key = process.env.VITE_NEWS_API_KEY || process.env.NEWS_API_KEY
  if (!key) {
    return res.status(500).json({ error: 'Missing API key' })
  }

  try {
    const response = await fetch(
      `https://newsapi.org/v2/top-headlines?country=us&pageSize=20&apiKey=${key}`
    )
    const data = await response.json()
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.status(200).json(data)
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch news' })
  }
}