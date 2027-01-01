
import { Buffer } from 'node:buffer'
import glob from './glob.ts'
import { spawnSync } from 'node:child_process'
import os from 'node:os'

const RE_SPACE = /\s/
const RE_INLINE_SPACE = /[^\S\r\n]/
const RE_LINE_BREAK = /\r|\n/
const RE_SECTION_DIRECTIVE = /^(Host|Match)$/i
const RE_MULTI_VALUE_DIRECTIVE = /^(GlobalKnownHostsFile|Host|IPQoS|SendEnv|UserKnownHostsFile|ProxyCommand|KnownHostsCommand|Match|CanonicalDomains|Include)$/i
const RE_COMMAND_DIRECTIVE = /^(ProxyCommand|KnownHostsCommand)$/i
// a value that is quoted from start to end
const RE_QUOTED_VALUE = /^"(?:\\.|[^"\\])*"$/
const RE_QUOTE_DIRECTIVE = /^(?:CertificateFile|IdentityFile|IdentityAgent|User|Include)$/i
const RE_SINGLE_LINE_DIRECTIVE = /^(Include|IdentityFile)$/i

/**
 * A type of line in an ssh-config file. Differentiates between directives,
 * comments, and empty lines.
 */
export enum LineType {
  /** line with a directive in an ssh-config file */
  DIRECTIVE = 1,
  /** line with a comment in an ssh-config file */
  COMMENT = 2,
  /** empty line in an ssh-config file */
  EMPTY = 3
}

/** A separator character in a directive. */
export type Separator = ' ' | '=' | '\t';

type Space = ' ' | '\t' | '\n';

/**
 * A directive in an ssh-config file. This is the main type of element in the
 * file. The directive primarily consists of a
 * {@link Directive.param | parameter}, and a {@link Directive.value | value},
 * much like a key-value pair.
 *
 * We additionally keep track of a few other fields in order to print out a
 * directive exactly as it was read, even though the used syntax is equivalent.
 */
export interface Directive {
  /** type of line, always {@link LineType.DIRECTIVE} */
  type: LineType.DIRECTIVE;
  /** unrelated string encountered before this directive */
  before: string;
  /** unrelated string encountered after this directive */
  after: string;
  /** parameter name of this directive */
  param: string;
  /** separator char used in this directive */
  separator: Separator;
  /**
   * the actual value of this directive. `raw` is the original spelling of a
   * command word that keeps its own quotes, like `~/bin/proxy-"%h"`
   */
  value: string | { val: string, separator: string, quoted?: boolean, raw?: string }[];
  /** whether or not quotes were used for the directive value */
  quoted?: boolean;
}

/** 
 * A section is a Host or Match directive in an ssh-config file. It includes a
 * reference to the contained config via {@link Section.config}.
 */
export interface Section extends Directive {
  /** the config contained in this section */
  config: SSHConfig;
}

/**
 * Represents a Match directive in an ssh-config file. It includes a reference
 * to the contained config via {@link Section.config}, and a map of all match
 * criteria via {@link Match.criteria}.
 */
export interface Match extends Section {
  /** the match criteria contained in this Match section */
  criteria: Record<string, string | {
     /** the value of this match criterion */
     val: string,
     /** separator used for this match criterion */
     separator: string,
     /** whether this match criterion was quoted */
     quoted?: boolean
  }[]>
}

/**
 * A comment in an ssh-config file. Stores the content of the comment as a
 * string in {@link Comment.content}.
 */
export interface Comment {
  /** type of line, always {@link LineType.COMMENT} */
  type: LineType.COMMENT;
  /** unrelated string encountered before this directive */
  before: string;
  /** unrelated string encountered after this directive */
  after: string;
  /** content of the comment */
  content: string;
}

/**
 * An empty or whitespace-only line in an ssh-config file. This is mainly used
 * to represent empty config ssh-config files. The actual whitespace characters
 * is usually stored in the {@link Empty.before | before} field. Storing it in
 * the {@link Empty.after | after} field is permitted, too.
 */
export interface Empty {
  /** type of line, always {@link LineType.COMMENT} */
  type: LineType.EMPTY
  /** unrelated string encountered before this directive */
  before: string,
  /** unrelated string encountered after this directive */
  after: string
}

/**
 * A single line in an ssh-config file. The union can be discrimiated via its
 * `type` property of type {@link LineType}.
 */
export type Line = Match | Section | Directive | Comment | Empty

/**
 * Options for finding a {@link Section} via Host or Match.
 */
export interface FindOptions {
  /** the host to look for */
  Host?: string;
}

/**
 * Options for querying an SSH config via host and user.
 */
export interface MatchOptions {
  /** the host of the query */
  Host: string;
  /** the user of the query */
  User?: string;
}

/**
 * Options for computing SSH config results.
 */
export interface ComputeOptions {
  /** when true, normalizes directive names to lowercase to match OpenSSH behavior */
  ignoreCase?: boolean;
  /**
   * Whether to evaluate Match exec criteria.
   *
   * Defaults to true for OpenSSH-compatible behavior. Set to false when
   * computing potentially untrusted config text to avoid shell execution.
   */
  matchExec?: boolean;
}

interface MatchParams {
  Host: string;
  HostName: string;
  OriginalHost: string;
  User: string;
  LocalUser: string;
}

interface ComputeContext {
  params: MatchParams;
  options: Required<ComputeOptions>;
  doFinalPass: boolean;
  inFinalPass: boolean;
}

const REPEATABLE_DIRECTIVES = [
  'IdentityFile',
  'LocalForward',
  'RemoteForward',
  'DynamicForward',
  'CertificateFile',
]

function compare(line: Directive, opts: FindOptions) {
  // @ts-ignore
  return opts.hasOwnProperty(line.param) && opts[line.param] === line.value
}

function getIndent(config: SSHConfig) {
  for (const line of config) {
    if (line.type === LineType.DIRECTIVE && 'config' in line) {
      for (const subline of line.config) {
        if (subline.before) {
          return subline.before
        }
      }
    }
  }

  return '  '
}

/** Split the value of a Match directive into its criteria, in order */
function parseCriteria(value: Directive['value']): [keyword: string, criterion: string | string[]][] {
  const values = typeof value === 'string' ? [value] : value.map(({ val }) => val)
  const result: [string, string | string[]][] = []

  for (let i = 0; i < values.length; i++) {
    const keyword = values[i]

    switch (keyword.toLowerCase().replace(/^!/, '')) {
      case 'all':
      case 'canonical':
      case 'final':
        result.push([keyword, []])
        break
      default:
        if (i + 1 >= values.length) {
          throw new Error(`Missing value for match criteria ${keyword}`)
        }
        result.push([keyword, values[++i]])
        break
    }
  }

  return result
}

type Criterion = Match['criteria'][string]

function criterionValues(criterion: Criterion): string | string[] {
  return Array.isArray(criterion) ? criterion.map(item => typeof item === 'string' ? item : item.val) : criterion
}

/** The map holds the last occurrence of each keyword in the parsed line. */
function getCriteria(line: Match): [keyword: string, criterion: string | string[]][] {
  const edited = Object.entries(line.criteria).map(([keyword, criterion]): [string, string | string[]] => (
    [keyword, criterionValues(criterion)]
  ))
  let parsed: [string, string | string[]][]
  try {
    parsed = parseCriteria(line.value)
  } catch {
    return edited
  }
  const remaining = new Map(edited)
  const ordered: typeof parsed = []
  for (let i = parsed.length - 1; i >= 0; i--) {
    const [keyword] = parsed[i]
    if (!Object.prototype.propertyIsEnumerable.call(line.criteria, keyword)) continue
    const value = remaining.get(keyword)
    ordered.push(value === undefined ? parsed[i] : [keyword, value])
    remaining.delete(keyword)
  }
  return [...ordered.reverse(), ...remaining]
}

function matchHostname(criterion: string | string[], hostname: string): boolean {
  const patterns = Array.isArray(criterion) ? criterion.map(pattern => pattern.toLowerCase()) : criterion.toLowerCase()
  return glob(patterns, hostname.toLowerCase())
}

function match(line: Match, context: ComputeContext): boolean {
  const criteria = getCriteria(line)

  // like OpenSSH, a positive `final` asks for the final pass even if another criterion fails
  if (!context.inFinalPass && criteria.some(([keyword]) => keyword.toLowerCase() === 'final')) {
    context.doFinalPass = true
  }

  const testCriterion = (key: string, criterion: string | string[]) => {
    switch (key.toLowerCase()) {
      case 'all':
        return true
      case 'final':
        return context.inFinalPass
      case 'exec':
        if (!context.options.matchExec) {
          return undefined
        }
        const command = `main() {
          ${criterion}
        }
        main`
        const { status } = spawnSync(command, { shell: true })
        return status === null ? undefined : status === 0
      case 'host':
        return matchHostname(criterion, context.params.HostName)
      case 'originalhost':
        return matchHostname(criterion, context.params.OriginalHost)
      case 'user':
        return glob(criterion, context.params.User)
      case 'localuser':
        return glob(criterion, context.params.LocalUser)
    }
  }

  for (const [keyword, criterion] of criteria) {
    const negated = keyword.startsWith('!')
    const result = testCriterion(negated ? keyword.slice(1) : keyword, criterion)

    // criteria that can't be tested never match, negated or not
    if (result === undefined || result === negated) {
      return false
    }
  }
  return true
}

/**
 * Represents parsed SSH config. Main element of this library.
 * 
 * A parsed SSH config is modelled as an array of {@link Line}s.
 */
export default class SSHConfig extends Array<Line> {
  /** shortcut to access {@link LineType.DIRECTIVE} */
  static readonly DIRECTIVE: LineType.DIRECTIVE = LineType.DIRECTIVE
  /** shortcut to access {@link LineType.COMMENT} */
  static readonly COMMENT: LineType.COMMENT = LineType.COMMENT
  /** shortcut to access {@link LineType.EMPTY} */
  static readonly EMPTY: LineType.EMPTY = LineType.EMPTY

  /**
   * Parse SSH config text into structured object.
   */
  public static parse(text: string | Buffer): SSHConfig {
    return parse(text)
  }

  /**
   * Stringify structured object into SSH config text.
   */
  public static stringify(config: SSHConfig): string {
    return stringify(config)
  }

  /**
   * Query SSH config by host.
   */
  public compute(host: string, options?: ComputeOptions): Record<string, string | string[]>;

  /**
   * Query SSH config by host and user.
   */
  public compute(opts: MatchOptions, computeOpts?: ComputeOptions): Record<string, string | string[]>;

  public compute(opts: string | MatchOptions, computeOpts?: ComputeOptions): Record<string, string | string[]> {
    if (typeof opts === 'string') opts = { Host: opts }

    let userInfo: { username: string }
    try {
      userInfo = os.userInfo()
    } catch {
      // os.userInfo() throws a SystemError if a user has no username or homedir.
      userInfo = { username: process.env.USER || process.env.USERNAME || '' }
    }

    const context: ComputeContext = {
      params: {
        Host: opts.Host,
        HostName: opts.Host,
        OriginalHost: opts.Host,
        User: userInfo.username,
        LocalUser: userInfo.username,
      },
      options: {
        ignoreCase: computeOpts?.ignoreCase === true,
        matchExec: computeOpts?.matchExec !== false,
      },
      inFinalPass: false,
      doFinalPass: false,
    }

    const obj: Record<string, string | string[]> = {}
    const resolved = new Set<string>()
    let sendEnvKey: string | undefined
    const setProperty = (name: string, value: string | { val: string, separator: string, quoted?: boolean }[]) => {
      const key = computeOpts?.ignoreCase ? name.toLowerCase() : name
      let val: string | string[]
      if (Array.isArray(value)) {
        if (RE_COMMAND_DIRECTIVE.test(key)) {
          val = value.map(({ val, separator, quoted }) => {
            return `${separator}${quoted ? `"${val.replace(/"/g, '\\"')}"` : val}`
          }).join('').trim()
        } else {
          val = value.map(({ val }) => val)
        }
      } else {
        val = value
      }
      const val0 = Array.isArray(val) ? val[0] : val
      // Use case-insensitive check for repeatable directives
      const isRepeatable = REPEATABLE_DIRECTIVES.some(d => d.toLowerCase() === name.toLowerCase())
      if (isRepeatable) {
        const list = (obj[key] || (obj[key] = [])) as string[]
        list.push(...([] as string[]).concat(val))
      } else if (/^SendEnv$/i.test(name)) {
        // All spellings share one list, keyed by the first matching directive.
        if (sendEnvKey === undefined) sendEnvKey = key
        let list = ([] as string[]).concat(obj[sendEnvKey] || [])
        for (const env of ([] as string[]).concat(val)) {
          list = env.startsWith('-') ? list.filter(item => !glob([env.slice(1)], item)) : [...list, env]
        }
        obj[sendEnvKey] = list
      } else if (obj[key] == null) {
        // the first HostName or User wins, no matter how it is spelled
        const param = name.toLowerCase()
        if (param === 'hostname' && !resolved.has(param) && !context.inFinalPass) {
          // like OpenSSH, Match host and the final pass see HostName with
          // its %h and %% tokens expanded. The final pass keeps the hostname
          // it started with.
          context.params.HostName = val0.replace(/%([%h])/g, (_, token) => token === 'h' ? context.params.Host : '%')
        } else if (param === 'user' && !resolved.has(param)) {
          context.params.User = val0
        }
        resolved.add(param)
        obj[key] = val
      }
    }

    if (opts.User !== undefined) {
      setProperty('User', opts.User)
    }

    const doPass = () => {
      for (const line of this) {
        if (line.type !== LineType.DIRECTIVE) continue
        // Host and Match directives are always case-insensitive (per OpenSSH behavior)
        // unlike Match host, a Host pattern is not split at commas
        if (/^host$/i.test(line.param) && glob(Array.isArray(line.value) ? line.value.map(({ val }) => val) : [line.value], context.params.Host)) {
          let canonicalizeHostName = false
          let canonicalDomains: string[] = []
          setProperty(line.param, line.value)
          for (const subline of (line as Section).config) {
            if (subline.type === LineType.DIRECTIVE) {
              setProperty(subline.param, subline.value)
              if (/^CanonicalizeHostName$/i.test(subline.param) && subline.value === 'yes') {
                canonicalizeHostName = true
              }
              if (/^CanonicalDomains$/i.test(subline.param) && Array.isArray(subline.value)) {
                canonicalDomains = subline.value.map(({ val }) => val)
              }
            }
          }

          if (canonicalDomains.length > 0 && canonicalizeHostName && context.params.Host === context.params.OriginalHost) {
            for (const domain of canonicalDomains) {
              const host = `${context.params.OriginalHost}.${domain}`
              const { status, stderr } = spawnSync('nslookup', [host])
              if (status === 0 && !/can't find/.test(stderr.toString())) {
                context.params.Host = host
                setProperty('Host', host)
                doPass()
                break
              }
            }
          }
        } else if (/^match$/i.test(line.param) && 'criteria' in line && match(line, context)) {
          for (const subline of (line as Section).config) {
            if (subline.type === LineType.DIRECTIVE) {
              setProperty(subline.param, subline.value)
            }
          }
        } else if (!/^(host|match)$/i.test(line.param)) {
          setProperty(line.param, line.value)
        }
      }
    }

    doPass()

    if (context.doFinalPass) {
      context.inFinalPass = true
      // like OpenSSH, the final pass matches Host against the lowercased hostname
      context.params.Host = context.params.HostName.toLowerCase()

      doPass()
    }

    return obj
  }


  /**
   * Find by Host or Match.
   */
  public override find(opts: FindOptions): Line | undefined;

  /**
   * Find by search function.
   * @param predicate Function to check against each line; should return a truthy value when a
   * matching line is given.
   */
  public override find(predicate: (line: Line, index: number, config: Line[]) => unknown): Line | undefined;

  public override find(opts: ((line: Line, index: number, config: Line[]) => unknown) | FindOptions) {
    if (typeof opts === 'function') return super.find(opts)

    if (!(opts && ('Host' in opts || 'Match' in opts))) {
      throw new Error('Can only find by Host or Match')
    }

    return super.find((line: Line) => 'param' in line && compare(line, opts))
  }


  /**
   * Remove section by Host or Match.
   */
  public remove(opts: FindOptions): Line[] | undefined;

  /**
   * Remove section by search function.
   * @param predicate Function to check against each line; should return a truthy value when a
   * matching line is given.
   */
  public remove(predicate: (line: Line, index: number, config: Line[]) => unknown): Line[] | undefined;

  public remove(opts: ((line: Line, index: number, config: Line[]) => unknown) | FindOptions) {
    let index: number

    if (typeof opts === 'function') {
      index = super.findIndex(opts)
    } else if (!(opts && ('Host' in opts || 'Match' in opts))) {
      throw new Error('Can only remove by Host or Match')
    } else {
      index = super.findIndex((line: Line) => 'param' in line && compare(line, opts))
    }

    if (index >= 0) return this.splice(index, 1)
  }

  /**
   * Convert this SSH config to its textual presentation via {@link stringify}.
   */
  public override toString(): string {
    return stringify(this)
  }

  /**
   * Append new section to existing SSH config.
   */
  public append(opts: Record<string, string | string[]>): SSHConfig {
    const indent = getIndent(this)
    const lastEntry = this.length > 0 ? this[this.length - 1] : null
    let config = lastEntry && (lastEntry as Section).config || this
    let configWas = this

    let lastLine = config.length > 0 ? config[config.length - 1] : lastEntry
    // terminate the last line before appending; `after` may hold a trailing
    // `#` comment without a line break when the input ends at EOF
    if (lastLine && !RE_LINE_BREAK.test(lastLine.after)) lastLine.after += '\n'

    let sectionLineFound = config !== configWas

    for (const param in opts) {
      const value = opts[param]
      const line: Directive = {
        type: LineType.DIRECTIVE,
        param,
        separator: ' ',
        value: Array.isArray(value) ? value.map((val, i) => ({ val, separator: i === 0 ? '' : ' ' })) : value,
        before: sectionLineFound ? indent : indent.replace(/  |\t/, ''),
        after: '\n',
      }

      if (RE_SECTION_DIRECTIVE.test(param)) {
        sectionLineFound = true
        line.before = indent.replace(/  |\t/, '')
        config = configWas
        // separate sections with an extra newline; the previous line may end
        // with a trailing `#` comment before its line break
        // https://github.com/cyjake/ssh-config/issues/23#issuecomment-564768248
        if (lastLine && (lastLine.after === '\n' || /[^\r\n]\r?\n$/.test(lastLine.after))) lastLine.after += '\n'
        config.push(line)
        config = (line as Section).config = new SSHConfig()
      } else {
        config.push(line)
      }
      lastLine = line
    }

    return configWas
  }

  /**
   * Prepend new section to existing SSH config.
   */
  public prepend(opts: Record<string, string | string[]>, beforeFirstSection = false): SSHConfig {
    const indent = getIndent(this)
    let config: SSHConfig = this
    let i = 0

    // insert above known sections
    if (beforeFirstSection) {
      while (i < this.length && !('config' in this[i])) {
        i += 1
      }

      if (i >= this.length) { // No sections in original config
        return this.append(opts)
      }
    }

    // Prepend new section above the first section
    let sectionLineFound = false
    let processedLines = 0

    for (const param in opts) {
      processedLines += 1
      const value = opts[param]
      const line: Directive = {
        type: LineType.DIRECTIVE,
        param,
        separator: ' ',
        value: Array.isArray(value) ? value.map((val, i) => ({ val, separator: i === 0 ? '' : ' ' })) : value,
        before: '',
        after: '\n',
      }

      if (RE_SECTION_DIRECTIVE.test(param)) {
        line.before = indent.replace(/  |\t/, '')
        config.splice(i, 0, line)
        config = (line as Section).config = new SSHConfig()
        sectionLineFound = true
        continue
      }

      // separate from previous sections with an extra newline
      if (processedLines === Object.keys(opts).length) {
        line.after += '\n'
      }

      if (!sectionLineFound) {
        config.splice(i, 0, line)
        i += 1

        // Add an extra newline if a single line directive like Include
        if (RE_SINGLE_LINE_DIRECTIVE.test(param)) {
          line.after += '\n'
        }
        continue
      }

      line.before = indent
      config.push(line)
    }

    return config
  }
}

/**
 * Parse SSH config text into structured object.
 */
export function parse(text: string | Buffer): SSHConfig {
  // Handle Buffer input by converting to string
  const input: string = typeof text === 'string' ? text : text.toString('utf-8')

  let i = 0
  let chr = next()
  let config: SSHConfig = new SSHConfig()
  let configWas = config

  function next() {
    return input[i++]
  }

  function space(pattern = RE_SPACE): Space {
    let spaces = ''

    while (pattern.test(chr)) {
      spaces += chr
      chr = next()
    }

    return spaces as Space
  }

  function linebreak() {
    let breaks = ''

    while (RE_LINE_BREAK.test(chr)) {
      breaks += chr
      chr = next()
    }

    return breaks
  }

  function parameter() {
    let param = ''

    while (chr && /[^ \t=\r\n]/.test(chr)) {
      param += chr
      chr = next()
    }

    return param
  }

  // stops at a line break, so that a keyword without a value does not take
  // the next line as its value
  function separator(): Separator {
    let sep: string = space(RE_INLINE_SPACE)

    if (chr === '=') {
      sep += chr
      chr = next()
      sep += space(RE_INLINE_SPACE)
    }

    return sep as Separator
  }

  // whitespace right before a trailing `#` comment, kept so that stringify
  // can reproduce the comment where it was
  let trailingSpace = ''

  function value() {
    let val = ''
    let quoted = false
    let escaped = false
    trailingSpace = ''

    while (chr && !RE_LINE_BREAK.test(chr)) {
      // backslash escapes only double quotes
      if (escaped) {
        val += chr === '"' ? chr : `\\${chr}`
        escaped = false
      }
      // ProxyCommand ssh -W "%h:%p" firewall.example.org
      else if (chr === '"' && (!val || quoted)) {
        quoted = !quoted
      }
      else if (chr === '\\') {
        escaped = true
      }
      else if (chr === '#' && !quoted) {
        break
      }
      else {
        val += chr
      }
      chr = next()
    }

    if (quoted || escaped) {
      throw new Error(`Unexpected line break at ${val}`)
    }

    trailingSpace = val.slice(val.trimEnd().length)
    return val.trim()
  }

  function comment(): Comment {
    const type = LineType.COMMENT
    let content = ''

    while (chr && !RE_LINE_BREAK.test(chr)) {
      content += chr
      chr = next()
    }

    return { type, content, before: '', after: '' }
  }

  // Host *.co.uk
  // Host * !local.dev
  // Host "foo bar"
  function values(param: string): { value: Directive['value'], quoted: boolean } {
    const results: { val: string, separator: string, quoted: boolean, raw?: string }[] = []
    const isCommand = RE_COMMAND_DIRECTIVE.test(param)
    let val = ''
    // current value as written, with its quotes and backslashes
    let raw = ''
    // whether current value is quoted or not
    let valQuoted = false
    // the separator preceding current value
    let valSeparator = ' '
    // whether current context is within quotations or not
    let quoted = false
    let escaped = false
    // spaces after the last complete value
    let spacesAfterValue = ''
    trailingSpace = ''

    const pushValue = () => {
      // ProxyCommand ~/bin/proxy-"%h"
      // the shell runs a command as written, and quotes around the whole word
      // would stop it from expanding `~`
      if (isCommand && (valQuoted || /\\[ \t]/.test(raw)) && !RE_QUOTED_VALUE.test(raw)) {
        results.push({ val: raw, raw, separator: valSeparator, quoted: false })
      } else {
        results.push({ val, separator: valSeparator, quoted: valQuoted })
      }
    }

    while (chr && !RE_LINE_BREAK.test(chr)) {
      if (escaped) {
        val += chr === '"' ? chr : `\\${chr}`
        escaped = false
        spacesAfterValue = ''
      }
      else if (chr === '"') {
        quoted = !quoted
        // a quoted value counts even when it is empty, like `ProxyCommand ""`
        valQuoted = true
        spacesAfterValue = ''
      }
      else if (chr === '\\') {
        escaped = true
        spacesAfterValue = ''
      }
      else if (quoted) {
        val += chr
        spacesAfterValue = ''
      }
      else if (/[ \t=]/.test(chr)) {
        if (val || valQuoted) {
          pushValue()
          val = ''
          raw = ''
          valQuoted = false
          valSeparator = chr
        }
        // spaces after the last complete value, kept for a potential trailing
        // `#` comment; reset as soon as another value starts
        spacesAfterValue += chr
      }
      else if (chr === '#' && results.length > 0) {
        trailingSpace = spacesAfterValue
        break
      }
      else {
        val += chr
        spacesAfterValue = ''
      }

      if (!spacesAfterValue) raw += chr
      chr = next()
    }

    if (quoted || escaped) {
      throw new Error(`Unexpected line break at ${results.map(({ val }) => val).concat(val).join(' ')}`)
    }
    if (val || valQuoted) pushValue()
    // nothing but separators after the keyword
    if (results.length === 0) throw new Error(`Missing argument for ${param}`)
    // like OpenSSH, a Host pattern can't be empty (`Host ""`, `Host foo ""`)
    if (/^Host$/i.test(param) && results.some(({ val }) => val === '')) {
      throw new Error(`Empty argument for ${param}`)
    }
    // a quoted empty value stays in a list, so that it keeps its quotes
    if (results.length > 1 || results[0].val === '') return { value: results, quoted: false }
    return { value: results[0].val, quoted: results[0].quoted }
  }

  function directive() {
    const type = LineType.DIRECTIVE
    const param = parameter()
    const sep = separator()

    // like OpenSSH, a keyword needs an argument on the same line. A quoted
    // empty argument, like `ProxyCommand ""`, is still an argument.
    if (param && (!chr || RE_LINE_BREAK.test(chr))) {
      throw new Error(`Missing argument for ${param}`)
    }

    // Host "foo bar" baz
    const startsWithQuote = chr === '"'
    // a single value of a multi-value directive is a string, like
    // `Host "foo bar"`, so its quotes are kept on the directive for stringify
    const { value: val, quoted } = RE_MULTI_VALUE_DIRECTIVE.test(param)
      ? values(param)
      : { value: value(), quoted: startsWithQuote }
    const result: Directive = {
      type,
      param,
      separator: sep,
      quoted,
      value: val,
      before: '',
      after: '',
    }
    if (!result.quoted) delete result.quoted

    // a `#` comment trailing the value on the same line, kept in `after` so
    // that stringify can reproduce it verbatim
    if (chr === '#') {
      result.after = trailingSpace + comment().content
    }

    if (/^Match$/i.test(param)) {
      if (typeof result.value === 'string') {
        result.value = [{ val: result.value, separator: '', quoted: result.quoted }]
      }

      (result as Match).criteria = Object.fromEntries(parseCriteria(result.value)) as Match['criteria']
    }
    return result
  }

  function line() {
    const before = space()
    const node = chr === '#' ? comment() : directive()
    const after = linebreak()

    node.before = before
    node.after += after

    return node
  }

  while (chr) {
    let node = line()

    if (node.type === LineType.DIRECTIVE && RE_SECTION_DIRECTIVE.test(node.param)) {
      config = configWas
      config.push(node)
      config = (node as Section).config = new SSHConfig()
    }
    else if (node.type === LineType.DIRECTIVE && !node.param) {
      // blank lines at file end
      if (config.length === 0) {
        if (configWas.length === 0) {
          configWas.push({ type: LineType.EMPTY, before: '', after: node.before })
        } else {
          configWas[configWas.length - 1].after += node.before
        }
      } else {
        config[config.length - 1].after += node.before
      }
    }
    else {
      config.push(node)
    }
  }

  return configWas
}

/**
 * Stringify structured object into SSH config text.
 */
export function stringify(config: SSHConfig): string {
  let str = ''

  function formatValue(value: string | string[] | Record<string, any>, quoted: boolean, isCommand = false) {
    if (Array.isArray(value)) {
      let result = ''
      for (const { val, separator, quoted, raw } of value) {
        // only an unchanged command word can reuse its original quoting
        const keepRaw = isCommand && val === raw
        result += (result ? separator : '') + formatValue(val, quoted || (!keepRaw && RE_SPACE.test(val)))
      }
      return result
    }
    // escape `"` so that the value round-trips through parse, mirroring how
    // parse unescapes `\"` inside quoted values
    return quoted ? `"${value.replace(/"/g, '\\"')}"` : value
  }

  function formatDirective(line: Directive) {
    const quoted = line.quoted
      || (RE_QUOTE_DIRECTIVE.test(line.param) && typeof line.value === 'string' && RE_SPACE.test(line.value))
    const value = formatValue(line.value, quoted, RE_COMMAND_DIRECTIVE.test(line.param))
    return `${line.param}${line.separator}${value}`
  }

  const format = (line: Line) => {
    str += line.before

    if (line.type === LineType.COMMENT) {
      str += line.content
    }
    else if (line.type === LineType.DIRECTIVE && REPEATABLE_DIRECTIVES.includes(line.param)) {
      (Array.isArray(line.value) ? line.value : [line.value]).forEach((value, i, values) => {
        str += formatDirective({ ...line, value: typeof value !== 'string' ? value.val : value })
        if (i < values.length - 1) str += `\n${line.before}`
      })
    }
    else if (line.type === LineType.DIRECTIVE) {
      str += formatDirective(line)
    }

    str += line.after

    if ('config' in line) {
      line.config.forEach(format)
    }
  }

  config.forEach(format)

  return str
}

export { glob, SSHConfig }
