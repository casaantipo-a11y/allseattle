// The Meta Pixel "AllSeattle.org Pixel" (client's ad account). The ID is public by nature (it sits in
// the page source), so it lives in code; META_PIXEL_ID overrides it, e.g. for a test pixel.
export const META_PIXEL_ID = process.env.META_PIXEL_ID?.trim() || '1177612861399678'
