import crypto from 'crypto'

const SALT = process.env.PRIVACY_SALT || 'dirmegle-privacy-salt'

export function hashIdentifier(value: string, salt?: string): string {
  return crypto.createHmac('sha256', salt || SALT).update(value).digest('hex')
}

export function redactIP(ip: string): string {
  if (!ip || ip === '::1' || ip === 'localhost') return 'localhost'
  if (ip.includes(':')) {
    const groups = ip.split(':')
    return groups.length >= 4
      ? `${groups.slice(0, 4).join(':')}:xxxx:xxxx:xxxx:xxxx`
      : 'xxxx::xxxx'
  }
  const octets = ip.split('.')
  return octets.length === 4 ? `${octets[0]}.${octets[1]}.xxx.xxx` : 'xxx.xxx.xxx.xxx'
}

export function generateEphemeralToken(): string {
  return crypto.randomBytes(32).toString('hex')
}

export function generateAnonymousHandle(): string {
  return `anon_${crypto.randomBytes(4).toString('hex')}`
}

export function hashEmail(email: string): string {
  return hashIdentifier(email.toLowerCase().trim())
}

export function generateAnonymousId(...identifiers: string[]): string {
  return hashIdentifier(identifiers.filter(Boolean).join('|'))
}
