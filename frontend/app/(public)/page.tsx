import fs from 'fs'
import path from 'path'
import { LandingPageRenderer } from '@/components/LandingPageRenderer'

export const dynamic = 'force-dynamic' // Ensure we read file on every request (or at least don't statically optimize to empty)

function extractScripts(html: string) {
  const scriptRegex = /<script\b([^>]*)>([\s\S]*?)<\/script>/g
  const scripts = []
  let match
  let cleanedHtml = html

  while ((match = scriptRegex.exec(html)) !== null) {
    const [fullMatch, attributes, content] = match
    const srcMatch = attributes.match(/src=["']([^"']*)["']/)
    const idMatch = attributes.match(/id=["']([^"']*)["']/)
    const typeMatch = attributes.match(/type=["']([^"']*)["']/)

    // Don't extract application/ld+json or similar unless necessary, but usually we need JS
    if (typeMatch && typeMatch[1] === 'application/ld+json') {
      continue
    }

    scripts.push({
      src: srcMatch ? srcMatch[1] : undefined,
      content: content ? content.trim() : undefined,
      id: idMatch ? idMatch[1] : undefined,
      type: typeMatch ? typeMatch[1] : undefined
    })

    // Remove script from HTML to avoid double handling (though innerHTML won't run them anyway, it's cleaner)
    cleanedHtml = cleanedHtml.replace(fullMatch, '')
  }

  return { scripts, cleanedHtml }
}

function extractHeadScripts(html: string) {
  const scriptRegex = /<script\b([^>]*)>([\s\S]*?)<\/script>/g
  const scripts = []
  let match

  while ((match = scriptRegex.exec(html)) !== null) {
    const [fullMatch, attributes, content] = match
    const srcMatch = attributes.match(/src=["']([^"']*)["']/)
    const idMatch = attributes.match(/id=["']([^"']*)["']/)
    const typeMatch = attributes.match(/type=["']([^"']*)["']/)

    // Ignore JSON-LD
    if (typeMatch && typeMatch[1] === 'application/ld+json') {
      continue
    }

    scripts.push({
      src: srcMatch ? srcMatch[1] : undefined,
      content: content ? content.trim() : undefined,
      id: idMatch ? idMatch[1] : undefined,
      type: typeMatch ? typeMatch[1] : undefined
    })
  }
  return scripts
}

export default async function Home() {
  const filePath = path.join(process.cwd(), 'public', 'original.html')
  let html = ''

  try {
    html = fs.readFileSync(filePath, 'utf-8')
  } catch (err) {
    console.error('Error reading original.html', err)
    return <div>Error loading landing page</div>
  }

  // Extract Body Content
  // We need to be careful to extract mostly inner content or the whole body tag attributes
  const bodyMatch = html.match(/<body([^>]*)>([\s\S]*)<\/body>/)
  let bodyContent = ''
  let bodyAttrs = ''

  if (bodyMatch) {
    bodyAttrs = bodyMatch[1]
    bodyContent = bodyMatch[2]
  } else {
    // Fallback if no body tag found (unlikely)
    bodyContent = html
  }

  // Extract Head Content (Styles mainly)
  // We want to keep CSS links. Meta tags might conflict with layout, but let's try to keep meaningful ones
  const headMatch = html.match(/<head>([\s\S]*)<\/head>/)
  let headContent = ''
  if (headMatch) {
    const fullHead = headMatch[1]
    // Filter out title, meta viewport, etc. to avoid conflicts? 
    // Actually, duplicate title is fine, latest wins. Duplicate viewport might be messy.
    // Let's keep link tags and style tags.
    const styleMatches = fullHead.match(/<link[^>]*rel=["']stylesheet["'][^>]*>|<style[^>]*>[\s\S]*?<\/style>/g)
    if (styleMatches) {
      headContent = styleMatches.join('\n')
    }
  }

  const { scripts: bodyScripts, cleanedHtml } = extractScripts(bodyContent)

  // Extract Head Scripts (jQuery etc)
  // We need to pass the FULL head content including scripts to this extractor, 
  // ensuring we don't duplicate them but we DO want them in the scripts array
  // Wait, `extractScripts` removes them from the HTML. 
  // For Head, we constructed `headContent` manually from styles only (line 72).
  // Meaning scripts are currently IGNORED.
  // We must parse the original `fullHead` (from line 68) to find scripts.

  let headScripts: any[] = []
  if (headMatch) {
    headScripts = extractHeadScripts(headMatch[1])
  }

  const allScripts = [...headScripts, ...bodyScripts]

  // Split HTML at insertion point
  const splitMarker = '<div id="pricing-insertion-point"></div>'
  const [htmlBefore, htmlAfter] = cleanedHtml.split(splitMarker)

  return (
    <LandingPageRenderer
      headContent={headContent}
      bodyAttrs={parseAttributes(bodyAttrs)}
      htmlBefore={htmlBefore || cleanedHtml} // Fallback if split fails
      htmlAfter={htmlAfter || ''}
      scripts={allScripts}
    />
  )
}

function parseAttributes(attrString: string) {
  const attrs: any = {}
  if (!attrString) return attrs

  const matches = attrString.match(/([a-zA-Z0-9-]+)=["']([^"']*)["']/g)
  if (matches) {
    matches.forEach(m => {
      const split = m.split('=')
      const key = split[0].trim()
      const val = split[1].replace(/['"]/g, '').trim()

      if (key === 'class') attrs.className = val
      else if (key === 'itemscope') attrs.itemScope = true // itemscope is usually a boolean attribute or empty
      else if (key === 'itemtype') attrs.itemType = val
      else attrs[key] = val
    })
  }

  // Handle boolean attributes that might not have value matches (regex above expects key="val")
  // itemscope often appears without value.
  if (attrString.includes('itemscope') && !attrs.itemScope) {
    attrs.itemScope = true
  }

  return attrs
}

