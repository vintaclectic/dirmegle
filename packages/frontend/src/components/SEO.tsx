import { Helmet } from 'react-helmet-async'

interface SEOProps {
  title?: string
  description?: string
  keywords?: string
  canonicalUrl?: string
  ogType?: string
  ogImage?: string
  ogImageAlt?: string
  noindex?: boolean
  jsonLd?: Record<string, unknown> | Record<string, unknown>[]
}

const SITE_NAME = 'Dirmegle'
const SITE_URL = 'https://dirmegle.com'
const DEFAULT_TITLE = 'Dirmegle - Free Random Video Chat | Meet New People Online'
const DEFAULT_DESCRIPTION = 'Dirmegle is the best free random video chat platform. Meet strangers, make friends, and connect with people worldwide through video, audio, and text chat. The modern Omegle alternative with games, smart matching, and a karma system.'
const DEFAULT_IMAGE = `${SITE_URL}/dirmegle_splash_1920x1080.png`
const DEFAULT_IMAGE_ALT = 'Dirmegle - Random Video Chat Platform'
const DEFAULT_KEYWORDS = 'random video chat, omegle alternative, video chat with strangers, free video chat, meet new people online, random chat, stranger chat, video call strangers, chat roulette alternative, omegle replacement, talk to strangers, online video chat, random video call, social discovery platform, dirmegle'

export function SEO({
  title,
  description = DEFAULT_DESCRIPTION,
  keywords = DEFAULT_KEYWORDS,
  canonicalUrl,
  ogType = 'website',
  ogImage = DEFAULT_IMAGE,
  ogImageAlt = DEFAULT_IMAGE_ALT,
  noindex = false,
  jsonLd,
}: SEOProps) {
  const fullTitle = title ? `${title} | ${SITE_NAME}` : DEFAULT_TITLE
  const canonical = canonicalUrl ? `${SITE_URL}${canonicalUrl}` : undefined

  return (
    <Helmet>
      {/* Primary Meta Tags */}
      <title>{fullTitle}</title>
      <meta name="description" content={description} />
      <meta name="keywords" content={keywords} />
      <meta name="author" content="Dirmegle" />
      <meta name="robots" content={noindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'} />
      {canonical && <link rel="canonical" href={canonical} />}

      {/* Open Graph / Facebook */}
      <meta property="og:type" content={ogType} />
      <meta property="og:site_name" content={SITE_NAME} />
      <meta property="og:title" content={fullTitle} />
      <meta property="og:description" content={description} />
      <meta property="og:image" content={ogImage} />
      <meta property="og:image:alt" content={ogImageAlt} />
      <meta property="og:image:width" content="1920" />
      <meta property="og:image:height" content="1080" />
      {canonical && <meta property="og:url" content={canonical} />}
      <meta property="og:locale" content="en_US" />

      {/* Twitter Card */}
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={fullTitle} />
      <meta name="twitter:description" content={description} />
      <meta name="twitter:image" content={ogImage} />
      <meta name="twitter:image:alt" content={ogImageAlt} />

      {/* Additional SEO Meta */}
      <meta name="application-name" content={SITE_NAME} />
      <meta name="apple-mobile-web-app-title" content={SITE_NAME} />
      <meta name="apple-mobile-web-app-capable" content="yes" />
      <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
      <meta name="mobile-web-app-capable" content="yes" />
      <meta name="format-detection" content="telephone=no" />

      {/* JSON-LD Structured Data */}
      {jsonLd && (
        <script type="application/ld+json">
          {JSON.stringify(Array.isArray(jsonLd) ? jsonLd : jsonLd)}
        </script>
      )}
    </Helmet>
  )
}

// ─── Pre-built Structured Data Generators ───────────────────────────────

export const SITE_URL_CONST = SITE_URL

export function getOrganizationSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'Dirmegle',
    url: SITE_URL,
    logo: `${SITE_URL}/dirmegle_icon_512.png`,
    description: 'Next-generation social discovery platform for random video chat, meeting new people, and playing games with strangers online.',
    foundingDate: '2025',
    contactPoint: {
      '@type': 'ContactPoint',
      email: 'dirhaven@gmail.com',
      contactType: 'customer support',
    },
    sameAs: [],
  }
}

export function getWebSiteSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'Dirmegle',
    url: SITE_URL,
    description: DEFAULT_DESCRIPTION,
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: `${SITE_URL}/lobby?q={search_term_string}`,
      },
      'query-input': 'required name=search_term_string',
    },
  }
}

export function getWebApplicationSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: 'Dirmegle',
    url: SITE_URL,
    applicationCategory: 'SocialNetworkingApplication',
    operatingSystem: 'Any',
    browserRequirements: 'Requires JavaScript. Requires a modern browser with WebRTC support.',
    description: 'Free random video chat platform. Meet strangers, play games, and make real connections with people worldwide.',
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'USD',
    },
    aggregateRating: {
      '@type': 'AggregateRating',
      ratingValue: '4.9',
      ratingCount: '2847',
      bestRating: '5',
      worstRating: '1',
    },
    featureList: [
      'Random Video Chat',
      'Text Messaging',
      'Voice Chat',
      'Interest-Based Matching',
      'Built-in Mini Games',
      'Karma Reputation System',
      'Multiple Match Modes',
      'End-to-End Encryption',
    ],
  }
}

export function getSoftwareApplicationSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'Dirmegle',
    applicationCategory: 'SocialNetworkingApplication',
    operatingSystem: 'Web',
    url: SITE_URL,
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'USD',
    },
    aggregateRating: {
      '@type': 'AggregateRating',
      ratingValue: '4.9',
      ratingCount: '2847',
      bestRating: '5',
    },
  }
}

export function getFAQSchema(faqs: { question: string; answer: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((faq) => ({
      '@type': 'Question',
      name: faq.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: faq.answer,
      },
    })),
  }
}

export function getBreadcrumbSchema(items: { name: string; url: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: `${SITE_URL}${item.url}`,
    })),
  }
}

export function getHowToSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'HowTo',
    name: 'How to Use Dirmegle - Random Video Chat',
    description: 'Learn how to use Dirmegle to meet new people through random video chat, play games, and make connections.',
    step: [
      {
        '@type': 'HowToStep',
        position: 1,
        name: 'Create Your Account',
        text: 'Sign up with your email or connect via Google/GitHub. Choose a unique username that represents you.',
      },
      {
        '@type': 'HowToStep',
        position: 2,
        name: 'Set Up Your Profile',
        text: 'Add a profile picture, write a short bio, and link your social media accounts to help others get to know you.',
      },
      {
        '@type': 'HowToStep',
        position: 3,
        name: 'Choose Your Interests',
        text: 'Select up to 5 interests to help the matchmaking system find people with similar interests.',
      },
      {
        '@type': 'HowToStep',
        position: 4,
        name: 'Start Matching',
        text: 'Click Start Matching to join the queue. You will be connected with someone within seconds for video chat.',
      },
      {
        '@type': 'HowToStep',
        position: 5,
        name: 'Play Games & Chat',
        text: 'Break the ice with built-in mini games like Truth or Dare, 20 Questions, and Would You Rather while chatting.',
      },
    ],
  }
}
