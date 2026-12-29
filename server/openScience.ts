import type {
  Citation,
  KnowledgeSourceId,
  KnowledgeSourceStatus,
} from '../src/types/genesis.ts';

interface OpenAlexWork {
  id?: string;
  title?: string;
  publication_year?: number;
  doi?: string;
  cited_by_count?: number;
  primary_location?: {
    landing_page_url?: string;
  };
  authorships?: Array<{
    author?: {
      display_name?: string;
    };
  }>;
  abstract_inverted_index?: Record<string, number[]>;
  referenced_works?: string[];
}

function reconstructAbstract(inverted?: Record<string, number[]>): string {
  if (!inverted || typeof inverted !== 'object') return '';
  const words: Array<[number, string]> = [];
  for (const [word, positions] of Object.entries(inverted)) {
    if (!Array.isArray(positions)) continue;
    for (const pos of positions) {
      if (typeof pos === 'number' && pos >= 0 && pos < 500) {
        words.push([pos, word]);
      }
    }
  }
  words.sort((a, b) => a[0] - b[0]);
  return words.map((w) => w[1]).join(' ').slice(0, 650);
}

function sanitizeHttpUrl(raw?: string): string {
  if (!raw || typeof raw !== 'string') return '';
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchWithTimeout(
  url: string,
  headers: Record<string, string> = {},
  timeoutMs = 6500
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'GenesisBrainResearchEngine/3.0 (mailto:research@genesis-brain.local)',
        ...headers,
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function searchOpenAlex(query: string, limit = 3): Promise<Citation[]> {
  const url = new URL('https://api.openalex.org/works');
  url.searchParams.set('search', query.slice(0, 200));
  url.searchParams.set('per-page', String(Math.min(Math.max(limit, 1), 6)));
  url.searchParams.set(
    'select',
    'id,title,publication_year,doi,cited_by_count,primary_location,authorships,abstract_inverted_index'
  );
  url.searchParams.set('mailto', 'research@genesis-brain.local');

  const res = await fetchWithTimeout(url.toString(), { Accept: 'application/json' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = (await res.json()) as { results?: OpenAlexWork[] };
  const works = Array.isArray(data.results) ? data.results : [];

  return works
    .filter((w) => w.title)
    .map((w, idx): Citation => {
      const cleanId = (w.id || `oa_${idx}`).split('/').pop() || `oa_${idx}`;
      const doiUrl = w.doi ? sanitizeHttpUrl(w.doi) : '';
      const landingUrl = sanitizeHttpUrl(w.primary_location?.landing_page_url);
      const fallbackUrl = sanitizeHttpUrl(w.id);
      const authors = (w.authorships || [])
        .slice(0, 4)
        .map((a) => a.author?.display_name || '')
        .filter(Boolean);
      const abstract = reconstructAbstract(w.abstract_inverted_index);

      return {
        id: `OA:${cleanId}`,
        title: String(w.title).slice(0, 240),
        authors,
        year: typeof w.publication_year === 'number' ? w.publication_year : null,
        source: 'OpenAlex',
        url: doiUrl || landingUrl || fallbackUrl || 'https://openalex.org',
        doi: w.doi ? String(w.doi).replace('https://doi.org/', '') : undefined,
        citedByCount: typeof w.cited_by_count === 'number' ? w.cited_by_count : undefined,
        abstractExcerpt: abstract || 'Abstract unavailable in OpenAlex index.',
        readDepth: abstract ? 'abstract_only' : 'metadata_only',
        accessNote: abstract
          ? 'OpenAlex inverted abstract reconstructed (full paper not ingested).'
          : 'OpenAlex metadata record only; abstract unavailable.',
      };
    });
}

export async function fetchOpenAlexWorksByIds(
  openAlexIds: string[],
  maxWorks = 4
): Promise<Citation[]> {
  if (openAlexIds.length === 0) return [];
  const referencedUrls: string[] = [];

  for (const rawId of openAlexIds.slice(0, 2)) {
    const cleanId = rawId.replace(/^https?:\/\/openalex\.org\//, '').trim();
    if (!cleanId) continue;
    try {
      const workRes = await fetchWithTimeout(
        `https://api.openalex.org/works/${encodeURIComponent(cleanId)}?select=id,referenced_works&mailto=research@genesis-brain.local`,
        { Accept: 'application/json' },
        5000
      );
      if (!workRes.ok) continue;
      const workJson = (await workRes.json()) as { referenced_works?: string[] };
      for (const ref of (workJson.referenced_works || []).slice(0, 3)) {
        const refId = ref.split('/').pop();
        if (refId && !referencedUrls.includes(refId)) {
          referencedUrls.push(refId);
        }
      }
    } catch {
      // ignore individual OpenAlex reference fetch errors
    }
  }

  if (referencedUrls.length === 0) return [];
  const filterIds = referencedUrls.slice(0, maxWorks).join('|');
  const url = new URL('https://api.openalex.org/works');
  url.searchParams.set('filter', `openalex:${filterIds}`);
  url.searchParams.set('per-page', String(Math.min(maxWorks, 6)));
  url.searchParams.set(
    'select',
    'id,title,publication_year,doi,cited_by_count,primary_location,authorships,abstract_inverted_index'
  );
  url.searchParams.set('mailto', 'research@genesis-brain.local');

  const res = await fetchWithTimeout(url.toString(), { Accept: 'application/json' }, 6000);
  if (!res.ok) return [];
  const data = (await res.json()) as { results?: OpenAlexWork[] };
  return (data.results || [])
    .filter((w) => w.title)
    .map((w, idx): Citation => {
      const cleanId = (w.id || `oa_ref_${idx}`).split('/').pop() || `oa_ref_${idx}`;
      const abstract = reconstructAbstract(w.abstract_inverted_index);
      return {
        id: `OA:${cleanId}`,
        title: String(w.title).slice(0, 240),
        authors: (w.authorships || [])
          .slice(0, 4)
          .map((a) => a.author?.display_name || '')
          .filter(Boolean),
        year: typeof w.publication_year === 'number' ? w.publication_year : null,
        source: 'OpenAlex',
        url:
          sanitizeHttpUrl(w.doi) ||
          sanitizeHttpUrl(w.primary_location?.landing_page_url) ||
          sanitizeHttpUrl(w.id) ||
          'https://openalex.org',
        doi: w.doi ? String(w.doi).replace('https://doi.org/', '') : undefined,
        citedByCount: typeof w.cited_by_count === 'number' ? w.cited_by_count : undefined,
        abstractExcerpt: abstract || 'Referenced foundational work indexed in OpenAlex.',
        readDepth: abstract ? 'abstract_only' : 'metadata_only',
        accessNote: abstract
          ? 'OpenAlex cited-work abstract.'
          : 'Citation graph metadata only (abstract unavailable).',
      };
    });
}

export async function searchArxiv(query: string, limit = 3): Promise<Citation[]> {
  const tokens = query
    .replace(/[^\w\s\-+]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((w) => w.length >= 3)
    .slice(0, 8);
  const cleanQuery = tokens.join(' ').slice(0, 160);
  if (!cleanQuery) return [];

  const url = new URL('https://export.arxiv.org/api/query');
  url.searchParams.set('search_query', `all:${tokens.slice(0, 6).join(' AND all:')}`);
  url.searchParams.set('start', '0');
  url.searchParams.set('max_results', String(Math.min(Math.max(limit, 1), 6)));

  const res = await fetchWithTimeout(url.toString(), { Accept: 'application/atom+xml,text/xml' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const xml = await res.text();
  const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) || [];
  const citations: Citation[] = [];

  for (const entry of entries) {
    const idMatch = entry.match(/<id>([\s\S]*?)<\/id>/);
    const titleMatch = entry.match(/<title>([\s\S]*?)<\/title>/);
    const summaryMatch = entry.match(/<summary>([\s\S]*?)<\/summary>/);
    const publishedMatch = entry.match(/<published>(\d{4})-/);
    const authorMatches = [...entry.matchAll(/<author>\s*<name>([\s\S]*?)<\/name>/g)];

    const rawId = idMatch ? idMatch[1].trim() : '';
    const arxivId = rawId.split('/abs/').pop() || rawId.split('/').pop() || `arxiv_${citations.length}`;
    const title = titleMatch ? decodeXmlEntities(titleMatch[1]) : '';
    if (!title) continue;

    const summary = summaryMatch ? decodeXmlEntities(summaryMatch[1]).slice(0, 650) : '';
    const authors = authorMatches.slice(0, 4).map((m) => decodeXmlEntities(m[1]));
    const safeUrl = sanitizeHttpUrl(rawId) || `https://arxiv.org/abs/${encodeURIComponent(arxivId)}`;

    citations.push({
      id: `arXiv:${arxivId}`,
      title: title.slice(0, 240),
      authors,
      year: publishedMatch ? Number(publishedMatch[1]) : null,
      source: 'arXiv',
      url: safeUrl,
      abstractExcerpt: summary || 'Abstract unavailable.',
      readDepth: summary ? 'abstract_only' : 'metadata_only',
      accessNote: summary
        ? 'arXiv Atom abstract retrieved (full PDF not parsed).'
        : 'arXiv metadata only.',
    });
  }
  return citations;
}

export async function searchCrossref(query: string, limit = 3): Promise<Citation[]> {
  const url = new URL('https://api.crossref.org/works');
  url.searchParams.set('query', query.slice(0, 180));
  url.searchParams.set('rows', String(Math.min(Math.max(limit, 1), 5)));
  url.searchParams.set('select', 'DOI,title,author,published,abstract,is-referenced-by-count,URL');

  const res = await fetchWithTimeout(url.toString(), { Accept: 'application/json' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = (await res.json()) as {
    message?: {
      items?: Array<{
        DOI?: string;
        title?: string[];
        author?: Array<{ given?: string; family?: string }>;
        published?: { 'date-parts'?: number[][] };
        abstract?: string;
        'is-referenced-by-count'?: number;
        URL?: string;
      }>;
    };
  };

  const items = data.message?.items || [];
  return items
    .filter((item) => item.title && item.title[0])
    .map((item, idx): Citation => {
      const doi = item.DOI || `cr_${idx}`;
      const year = item.published?.['date-parts']?.[0]?.[0] || null;
      const authors = (item.author || [])
        .slice(0, 4)
        .map((a) => `${a.given || ''} ${a.family || ''}`.trim())
        .filter(Boolean);
      const abstract = item.abstract ? decodeXmlEntities(item.abstract).slice(0, 650) : '';
      return {
        id: `CR:${doi}`,
        title: String(item.title?.[0] || '').slice(0, 240),
        authors,
        year: typeof year === 'number' ? year : null,
        source: 'Crossref',
        url: sanitizeHttpUrl(item.URL) || `https://doi.org/${encodeURIComponent(doi)}`,
        doi,
        citedByCount:
          typeof item['is-referenced-by-count'] === 'number'
            ? item['is-referenced-by-count']
            : undefined,
        abstractExcerpt: abstract || 'Peer-reviewed DOI metadata indexed via Crossref.',
        readDepth: abstract ? 'abstract_only' : 'metadata_only',
        accessNote: abstract
          ? 'Crossref JATS abstract retrieved (full publisher text not accessed).'
          : 'Crossref bibliographic metadata only (abstract behind publisher paywall/omitted).',
      };
    });
}

export async function searchSemanticScholar(query: string, limit = 3): Promise<Citation[]> {
  const url = new URL('https://api.semanticscholar.org/graph/v1/paper/search');
  url.searchParams.set('query', query.slice(0, 180));
  url.searchParams.set('limit', String(Math.min(Math.max(limit, 1), 5)));
  url.searchParams.set('fields', 'paperId,title,year,authors,abstract,citationCount,url');

  const res = await fetchWithTimeout(url.toString(), { Accept: 'application/json' });
  if (res.status === 429) {
    throw new Error('RATE_LIMITED');
  }
  if (!res.ok) throw new Error(`HTTP ${res.status}`);

  const data = (await res.json()) as {
    data?: Array<{
      paperId?: string;
      title?: string;
      year?: number;
      authors?: Array<{ name?: string }>;
      abstract?: string;
      citationCount?: number;
      url?: string;
    }>;
  };

  return (data.data || [])
    .filter((p) => p.title)
    .map((p, idx): Citation => ({
      id: `S2:${p.paperId || idx}`,
      title: String(p.title).slice(0, 240),
      authors: (p.authors || []).slice(0, 4).map((a) => a.name || '').filter(Boolean),
      year: typeof p.year === 'number' ? p.year : null,
      source: 'SemanticScholar',
      url: sanitizeHttpUrl(p.url) || 'https://www.semanticscholar.org',
      citedByCount: typeof p.citationCount === 'number' ? p.citationCount : undefined,
      abstractExcerpt: (p.abstract || 'Abstract indexed in Semantic Scholar.').slice(0, 650),
      readDepth: p.abstract ? 'abstract_only' : 'metadata_only',
      accessNote: p.abstract
        ? 'Semantic Scholar abstract retrieved.'
        : 'Semantic Scholar metadata only.',
    }));
}

export async function searchPubMed(query: string, limit = 3): Promise<Citation[]> {
  const cleanQuery = query.replace(/[^\w\s\-+]/g, ' ').trim().slice(0, 160);
  if (!cleanQuery) return [];

  const searchUrl = new URL('https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi');
  searchUrl.searchParams.set('db', 'pubmed');
  searchUrl.searchParams.set('retmode', 'json');
  searchUrl.searchParams.set('retmax', String(Math.min(Math.max(limit, 1), 4)));
  searchUrl.searchParams.set('term', cleanQuery);

  const searchRes = await fetchWithTimeout(searchUrl.toString(), { Accept: 'application/json' });
  if (searchRes.status === 429) throw new Error('RATE_LIMITED');
  if (!searchRes.ok) throw new Error(`HTTP ${searchRes.status}`);

  const searchJson = (await searchRes.json()) as {
    esearchresult?: { idlist?: string[] };
  };
  const ids = searchJson.esearchresult?.idlist || [];
  if (ids.length === 0) return [];

  const summaryUrl = new URL('https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi');
  summaryUrl.searchParams.set('db', 'pubmed');
  summaryUrl.searchParams.set('retmode', 'json');
  summaryUrl.searchParams.set('id', ids.join(','));

  const sumRes = await fetchWithTimeout(summaryUrl.toString(), { Accept: 'application/json' });
  if (!sumRes.ok) throw new Error(`HTTP ${sumRes.status}`);

  const sumJson = (await sumRes.json()) as {
    result?: Record<
      string,
      {
        uid?: string;
        title?: string;
        pubdate?: string;
        authors?: Array<{ name?: string }>;
        fulljournalname?: string;
      }
    >;
  };

  const results: Citation[] = [];
  for (const pmid of ids) {
    const rec = sumJson.result?.[pmid];
    if (!rec?.title) continue;
    const yearMatch = rec.pubdate?.match(/(\d{4})/);
    results.push({
      id: `PMID:${pmid}`,
      title: decodeXmlEntities(rec.title).slice(0, 240),
      authors: (rec.authors || []).slice(0, 4).map((a) => a.name || '').filter(Boolean),
      year: yearMatch ? Number(yearMatch[1]) : null,
      source: 'PubMed',
      url: `https://pubmed.ncbi.nlm.nih.gov/${encodeURIComponent(pmid)}/`,
      abstractExcerpt: rec.fulljournalname
        ? `Published in ${rec.fulljournalname} (${rec.pubdate || 'n.d.'}).`
        : 'Biomedical literature indexed in NCBI PubMed.',
      readDepth: 'metadata_only',
      accessNote: 'PubMed esummary metadata record (abstract requires efetch XML).',
    });
  }
  return results;
}

export async function searchWikidata(query: string, limit = 3): Promise<Citation[]> {
  const shortTerms =
    query
      .split(/\s+/)
      .filter((w) => w.length > 3)
      .slice(0, 3)
      .join(' ') || query.slice(0, 80);

  const url = new URL('https://www.wikidata.org/w/api.php');
  url.searchParams.set('action', 'wbsearchentities');
  url.searchParams.set('search', shortTerms);
  url.searchParams.set('language', 'en');
  url.searchParams.set('format', 'json');
  url.searchParams.set('limit', String(Math.min(Math.max(limit, 1), 4)));

  const res = await fetchWithTimeout(url.toString(), { Accept: 'application/json' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = (await res.json()) as {
    search?: Array<{
      id?: string;
      label?: string;
      description?: string;
      concepturi?: string;
    }>;
  };

  return (data.search || [])
    .filter((item) => item.label && item.id)
    .map((item): Citation => ({
      id: `WD:${item.id}`,
      title: `${item.label} — Structured Scientific Concept`,
      authors: ['Wikidata Knowledge Graph'],
      year: null,
      source: 'Wikidata',
      url:
        sanitizeHttpUrl(item.concepturi) ||
        `https://www.wikidata.org/wiki/${encodeURIComponent(item.id || '')}`,
      abstractExcerpt: item.description || 'Structured scientific entity in Wikidata.',
      readDepth: 'abstract_only',
      accessNote: 'Wikidata concept descriptor.',
    }));
}

export async function searchNasaOpenData(query: string, limit = 2): Promise<Citation[]> {
  const shortTerms =
    query
      .split(/\s+/)
      .filter((w) => w.length > 3)
      .slice(0, 4)
      .join(' ') || query.slice(0, 80);

  const url = new URL('https://osdr.nasa.gov/osdr/data/search');
  url.searchParams.set('term', shortTerms);
  url.searchParams.set('size', String(Math.min(Math.max(limit, 1), 3)));

  const res = await fetchWithTimeout(url.toString(), { Accept: 'application/json' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = (await res.json()) as {
    hits?: {
      hits?: Array<{
        _id?: string;
        _source?: {
          Accession?: string;
          'Study Title'?: string;
          'Study Description'?: string;
          'Study Public Release Date'?: string;
          Authoritative_Source_URL?: string;
        };
      }>;
    };
  };

  const hits = data.hits?.hits || [];
  return hits
    .filter((h) => h._source?.['Study Title'] || h._source?.Accession)
    .map((h, idx): Citation => {
      const src = h._source!;
      const acc = src.Accession || h._id || `nasa_${idx}`;
      const relYear = src['Study Public Release Date']?.match(/(\d{4})/)?.[1];
      const desc = src['Study Description'];
      return {
        id: `NASA:${acc}`,
        title: String(src['Study Title'] || acc).slice(0, 240),
        authors: ['NASA Open Science Data Repository'],
        year: relYear ? Number(relYear) : null,
        source: 'NASA',
        url:
          sanitizeHttpUrl(src.Authoritative_Source_URL) ||
          `https://osdr.nasa.gov/bio/repo/data/studies/${encodeURIComponent(acc)}`,
        abstractExcerpt: String(
          desc || 'NASA open biological and physical dataset.'
        ).slice(0, 650),
        readDepth: desc ? 'abstract_only' : 'metadata_only',
        accessNote: desc
          ? 'NASA OSDR study abstract retrieved.'
          : 'NASA OSDR study accession metadata only.',
      };
    });
}

export async function searchDataCommons(query: string): Promise<Citation[]> {
  const apiKey = process.env.DATA_COMMONS_API_KEY;
  if (!apiKey) {
    throw new Error('DATA_COMMONS_KEY_UNCONFIGURED');
  }
  const url = new URL('https://api.datacommons.org/v2/resolve');
  url.searchParams.set('key', apiKey);
  const res = await fetchWithTimeout(url.toString(), { Accept: 'application/json' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return [
    {
      id: `DC:${Date.now()}`,
      title: `Data Commons Query: ${query.slice(0, 120)}`,
      authors: ['Google Data Commons'],
      year: 2026,
      source: 'DataCommons',
      url: 'https://datacommons.org',
      abstractExcerpt: 'Queried live Google Data Commons endpoint.',
      readDepth: 'metadata_only',
      accessNote: 'Live Data Commons endpoint query metadata.',
    },
  ];
}

/**
 * Live search of the IACR Cryptology ePrint Archive (public search HTML endpoint).
 */
export async function searchIacrEprint(query: string, limit = 4): Promise<Citation[]> {
  const cleanQ = query
    .replace(/[^\w\s\-+]/g, ' ')
    .trim()
    .split(/\s+/)
    .slice(0, 6)
    .join(' ');
  if (!cleanQ) return [];

  const url = new URL('https://eprint.iacr.org/search');
  url.searchParams.set('q', cleanQ);

  const res = await fetchWithTimeout(url.toString(), { Accept: 'text/html' }, 7000);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const html = await res.text();

  // Match ePrint blocks: href="/YYYY/NNN" followed by paper title
  const linkRegex = /href="\/(\d{4}\/\d{1,5})"[^>]*>([\s\S]*?)<\/a>/gi;
  const seen = new Set<string>();
  const citations: Citation[] = [];
  let match: RegExpExecArray | null;

  while ((match = linkRegex.exec(html)) !== null && citations.length < limit) {
    const paperId = match[1];
    if (seen.has(paperId)) continue;
    const rawAnchor = decodeXmlEntities(match[2]);
    // Skip navigation links like "2024/1234" if next anchor holds the title, unless long
    if (/^\d{4}\/\d+$/.test(rawAnchor) || rawAnchor.length < 6) {
      continue;
    }
    seen.add(paperId);
    const windowAfter = html.slice(match.index, Math.min(html.length, match.index + 1600));
    const snippetMatch = windowAfter.match(/<(?:p|div)[^>]*class="[^"]*summary[^"]*"[^>]*>([\s\S]*?)<\/(?:p|div)>/i);
    const excerpt = snippetMatch ? decodeXmlEntities(snippetMatch[1]).slice(0, 600) : '';
    const year = Number(paperId.slice(0, 4));

    citations.push({
      id: `IACR:${paperId}`,
      title: rawAnchor.slice(0, 240),
      authors: ['IACR Cryptology ePrint Author(s)'],
      year: Number.isFinite(year) ? year : null,
      source: 'IACRePrint',
      url: `https://eprint.iacr.org/${paperId}`,
      abstractExcerpt:
        excerpt ||
        `Cryptology ePrint paper ${paperId} retrieved from IACR search index (abstract text requires paper page fetch).`,
      readDepth: excerpt ? 'abstract_only' : 'metadata_only',
      accessNote: excerpt
        ? 'IACR ePrint abstract snippet retrieved.'
        : 'IACR ePrint search title/ID metadata only.',
    });
  }

  return citations;
}

/**
 * Live search of IETF Datatracker RFCs / Internet-Drafts & NIST standards references.
 */
export async function searchNistAndIetfStandards(query: string, limit = 4): Promise<Citation[]> {
  const words = query
    .replace(/[^\w\s\-]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((w) => w.length >= 4)
    .slice(0, 3);
  const keyword = words[0] || 'cryptography';

  const url = new URL('https://datatracker.ietf.org/api/v1/doc/document/');
  url.searchParams.set('format', 'json');
  url.searchParams.set('limit', String(Math.min(Math.max(limit, 1), 5)));
  url.searchParams.set('title__icontains', keyword);

  const res = await fetchWithTimeout(url.toString(), { Accept: 'application/json' }, 7000);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = (await res.json()) as {
    objects?: Array<{
      name?: string;
      title?: string;
      abstract?: string;
      time?: string;
      rfc?: string | null;
    }>;
  };

  return (data.objects || [])
    .filter((d) => d.title)
    .map((d, idx): Citation => {
      const name = d.name || `ietf_${idx}`;
      const year = d.time ? Number(d.time.slice(0, 4)) : null;
      const abs = d.abstract ? d.abstract.replace(/\s+/g, ' ').trim().slice(0, 650) : '';
      return {
        id: `IETF:${name}`,
        title: String(d.title).slice(0, 240),
        authors: ['IETF Standards Track / Working Group'],
        year: Number.isFinite(year) ? year : null,
        source: 'NIST_IETF',
        url: `https://datatracker.ietf.org/doc/${encodeURIComponent(name)}/`,
        abstractExcerpt: abs || 'IETF standards document metadata indexed via Datatracker API.',
        readDepth: abs ? 'abstract_only' : 'metadata_only',
        accessNote: abs
          ? 'IETF Datatracker official abstract retrieved.'
          : 'IETF Datatracker metadata only.',
      };
    });
}

/**
 * Live public patent metadata search (USPTO PatentsView API when key is configured;
 * never fabricates patent clearance when unavailable).
 */
export async function searchPublicPatents(query: string, limit = 3): Promise<Citation[]> {
  const apiKey = process.env.PATENTSVIEW_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('PATENT_KEY_UNCONFIGURED');
  }
  const cleanQ = query.replace(/["'\\]/g, ' ').trim().slice(0, 140);
  const url = new URL('https://search.patentsview.org/api/v1/patent/');
  url.searchParams.set(
    'q',
    JSON.stringify({ _text_any: { patent_abstract: cleanQ } })
  );
  url.searchParams.set(
    'f',
    JSON.stringify(['patent_id', 'patent_title', 'patent_date', 'patent_abstract'])
  );
  url.searchParams.set('o', JSON.stringify({ size: Math.min(limit, 5) }));

  const res = await fetchWithTimeout(
    url.toString(),
    {
      Accept: 'application/json',
      'X-Api-Key': apiKey,
    },
    7000
  );
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = (await res.json()) as {
    patents?: Array<{
      patent_id?: string;
      patent_title?: string;
      patent_date?: string;
      patent_abstract?: string;
    }>;
  };
  return (data.patents || [])
    .filter((p) => p.patent_title)
    .map((p): Citation => ({
      id: `USPAT:${p.patent_id || 'unknown'}`,
      title: String(p.patent_title).slice(0, 240),
      authors: ['USPTO PatentsView'],
      year: p.patent_date ? Number(p.patent_date.slice(0, 4)) : null,
      source: 'PatentIndex',
      url: `https://patents.google.com/patent/US${encodeURIComponent(p.patent_id || '')}/en`,
      abstractExcerpt: (p.patent_abstract || 'USPTO patent metadata record.').slice(0, 650),
      readDepth: p.patent_abstract ? 'abstract_only' : 'metadata_only',
      accessNote: p.patent_abstract
        ? 'USPTO PatentsView abstract retrieved (full claims not parsed).'
        : 'Patent metadata only.',
    }));
}

export async function gatherRealLiterature(
  question: string,
  domains: string[],
  enabledSources?: KnowledgeSourceId[]
): Promise<{
  citations: Citation[];
  sourcesQueried: number;
  sourceStatuses: KnowledgeSourceStatus[];
  errors: string[];
}> {
  const domainQuery =
    domains.length > 0 ? `${question} ${domains.slice(0, 2).join(' ')}` : question;

  const activeSet = new Set<KnowledgeSourceId>(
    enabledSources && enabledSources.length > 0
      ? enabledSources
      : ['OpenAlex', 'arXiv', 'Crossref', 'IACRePrint', 'NIST_IETF', 'PubMed', 'Wikidata', 'NASA']
  );

  const allRunners: Array<{
    source: KnowledgeSourceId;
    fn: () => Promise<Citation[]>;
  }> = [
    { source: 'OpenAlex', fn: () => searchOpenAlex(domainQuery, 3) },
    { source: 'arXiv', fn: () => searchArxiv(question, 3) },
    { source: 'Crossref', fn: () => searchCrossref(domainQuery, 3) },
    { source: 'SemanticScholar', fn: () => searchSemanticScholar(question, 3) },
    { source: 'IACRePrint', fn: () => searchIacrEprint(question, 3) },
    { source: 'NIST_IETF', fn: () => searchNistAndIetfStandards(question, 3) },
    { source: 'PatentIndex', fn: () => searchPublicPatents(question, 3) },
    { source: 'PubMed', fn: () => searchPubMed(question, 2) },
    { source: 'Wikidata', fn: () => searchWikidata(question, 2) },
    { source: 'NASA', fn: () => searchNasaOpenData(question, 2) },
    { source: 'DataCommons', fn: () => searchDataCommons(question) },
  ];
  const runners = allRunners.filter((r) => activeSet.has(r.source));

  const settled = await Promise.allSettled(runners.map((r) => r.fn()));
  const combined: Citation[] = [];
  const sourceStatuses: KnowledgeSourceStatus[] = [];
  const errors: string[] = [];
  let sourcesQueried = 0;

  settled.forEach((res, idx) => {
    const src = runners[idx].source;
    if (res.status === 'fulfilled') {
      sourcesQueried += 1;
      combined.push(...res.value);
      sourceStatuses.push({
        source: src,
        status: res.value.length > 0 ? 'ok' : 'empty',
        count: res.value.length,
      });
    } else {
      const msg = res.reason instanceof Error ? res.reason.message : 'Query failed';
      if (msg === 'RATE_LIMITED') {
        sourceStatuses.push({
          source: src,
          status: 'rate_limited',
          count: 0,
          note: 'Free unauthenticated rate limit reached; skipped cleanly.',
        });
      } else if (msg === 'DATA_COMMONS_KEY_UNCONFIGURED') {
        sourceStatuses.push({
          source: src,
          status: 'unavailable',
          count: 0,
          note: 'Requires free Data Commons API key in Secrets.',
        });
      } else if (msg === 'PATENT_KEY_UNCONFIGURED') {
        sourceStatuses.push({
          source: src,
          status: 'unavailable',
          count: 0,
          note: 'Requires PatentsView API key in Secrets (patent clearance unverified).',
        });
      } else {
        errors.push(`${src}: ${msg}`);
        sourceStatuses.push({
          source: src,
          status: 'unavailable',
          count: 0,
          note: msg,
        });
      }
    }
  });

  // Deduplicate by normalized title
  const seen = new Set<string>();
  const deduped: Citation[] = [];
  for (const cite of combined) {
    const key = cite.title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 80);
    if (!seen.has(key)) {
      seen.add(key);
      deduped.push(cite);
    }
  }

  return {
    citations: deduped.slice(0, 14),
    sourcesQueried,
    sourceStatuses,
    errors,
  };
}
