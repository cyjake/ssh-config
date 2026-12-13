import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { SSHConfig, parse, LineType, type Line } from '../../src/ssh-config.ts'
import { readFixture } from '../helpers.ts'

const { COMMENT, DIRECTIVE } = SSHConfig

describe('parse', function() {
  it('.parse empty config', async function() {
    assert.equal(parse('').length, 0)
    assert.equal(parse('\n').length, 1)
    assert.equal(parse('  \n  ').length, 1)
  })

  it('.parse simple config', async function() {
    const config = parse(await readFixture('config'))

    assert.equal(config[0].type, DIRECTIVE)
    assert.equal(config[0].param, 'ControlMaster')
    assert.equal(config[0].value, 'auto')
    assert.equal(config.length, 7)

    assert.deepEqual(config.find({ Host: 'tahoe1' }), {
      type: DIRECTIVE,
      before: '',
      after: '\n',
      param: 'Host',
      separator: ' ',
      value: 'tahoe1',
      config: new SSHConfig({
        type: DIRECTIVE,
        before: '  ',
        after: '\n',
        param: 'HostName',
        separator: ' ',
        value: 'tahoe1.com',
      }, {
        type: DIRECTIVE,
        before: '  ',
        after: '\n\n',
        param: 'Compression',
        separator: ' ',
        value: 'yes'
      })
    })
  })

  it('.parse config with parameters and values separated by =', function() {
    const config = parse(`
      Host=tahoe4
        HostName=tahoe4.com
        User=keanu
    `)

    assert.deepEqual(config[0], {
      type: DIRECTIVE,
      before: '\n      ',
      after: '\n',
      param: 'Host',
      separator: '=',
      value: 'tahoe4',
      config: new SSHConfig({
        type: DIRECTIVE,
        before: '        ',
        after: '\n',
        param: 'HostName',
        separator: '=',
        value: 'tahoe4.com'
      },{
        type: DIRECTIVE,
        before: '        ',
        after: '\n    ',
        param: 'User',
        separator: '=',
        value: 'keanu'
      })
    })
  })

  it('.parse comments', function() {
    const config = parse(`
      # I'd like to travel to lake tahoe.
      Host tahoe1
        HostName tahoe1.com

      # or whatever place it is.
      # I just need another vocation.
      Host *
        IdentityFile ~/.ssh/ids/whosyourdaddy
    `)

    assert.equal(config[0].type, COMMENT)
    assert.equal(config[0].content, "# I'd like to travel to lake tahoe.")

    // The comments goes with sections. So the structure is not the way it seems.
    assert.equal(config[1].type, DIRECTIVE)
    assert.ok('config' in config[1])
    assert.equal(config[1].config[1].type, COMMENT)
    assert.equal(config[1].config[1].content, '# or whatever place it is.')
  })

  it('.parse multiple IdentityFile', function() {
    const config = parse(`
      # Fallback Identify Files
      IdentityFile ~/.ssh/ids/%h/%r/id_rsa
      IdentityFile ~/.ssh/ids/%h/id_rsa
      IdentityFile ~/.ssh/id_rsa
    `)

    assert.equal(config[1].type, DIRECTIVE)
    assert.equal(config[1].param, 'IdentityFile')
    assert.equal(config[1].value, '~/.ssh/ids/%h/%r/id_rsa')

    assert.equal(config[2].type, DIRECTIVE)
    assert.equal(config[2].param, 'IdentityFile')
    assert.equal(config[2].value, '~/.ssh/ids/%h/id_rsa')

    assert.equal(config[3].type, DIRECTIVE)
    assert.equal(config[3].param, 'IdentityFile')
    assert.equal(config[3].value, '~/.ssh/id_rsa')
  })

  it('.parse IdentityFile with spaces', function() {
    const config = parse(`
      IdentityFile C:\\Users\\John Doe\\.ssh\\id_rsa
      IdentityFile "C:\\Users\\John Doe\\.ssh\\id_rsa"
    `)

    assert.equal(config[0].type, DIRECTIVE)
    assert.equal(config[0].param, 'IdentityFile')
    assert.equal(config[0].value, 'C:\\Users\\John Doe\\.ssh\\id_rsa')

    assert.equal(config[1].type, DIRECTIVE)
    assert.equal(config[1].param, 'IdentityFile')
    assert.equal(config[1].value, 'C:\\Users\\John Doe\\.ssh\\id_rsa')
  })

  it('.parse quoted values with escaped double quotes', function() {
    const config = parse('IdentityFile "C:\\Users\\John\\" Doe\\.ssh\\id_rsa"')
    assert.equal(config[0].type, DIRECTIVE)
    assert.equal(config[0].param, 'IdentityFile')
    assert.equal(config[0].value, 'C:\\Users\\John" Doe\\.ssh\\id_rsa')
  })

  it('.parse unquoted values that contain double quotes', function() {
    const config = parse('ProxyCommand ssh -W "%h:%p" firewall.example.org')
    assert.equal(config[0].type, DIRECTIVE)
    assert.equal(config[0].param, 'ProxyCommand')
    assert.ok(Array.isArray(config[0].value))
    assert.deepEqual(config[0].value.map(({ val }: { val: string }) => val), [
      'ssh',
      '-W',
      '%h:%p',
      'firewall.example.org',
    ])
  })

  // https://github.com/microsoft/vscode-remote-release/issues/5562
  it('.parse ProxyCommand with multiple args, some quoted', function() {
    const config = parse(`
      Host foo
        ProxyCommand "C:\\foo bar\\baz.exe" "arg" "arg" "arg"
    `)

    assert.equal(config[0].type, DIRECTIVE)
    assert.ok('config' in config[0])
    assert.equal(config[0].config[0].type, DIRECTIVE)
    assert.equal(config[0].config[0].param, 'ProxyCommand')
    assert.ok(Array.isArray(config[0].config[0].value))
    assert.deepEqual(config[0].config[0].value.map(({ val }: { val: string }) => val), ['C:\\foo bar\\baz.exe', 'arg', 'arg', 'arg'])
  })

  it('.parse open ended values', function() {
    assert.throws(() => parse('IdentityFile "C:\\'), /Unexpected line break/)
    assert.throws(() => parse('Host "foo bar'), /Unexpected line break/)
    assert.throws(() => parse('Host "foo bar\\"'), /Unexpected line break/)
  })

  it('.parse Host with quoted hosts that contain spaces', function() {
    const config = parse('Host "foo bar"')
    assert.equal(config[0].type, DIRECTIVE)
    assert.equal(config[0].param, 'Host')
    assert.equal(config[0].value, 'foo bar')
  })

  it('.parse Host with multiple patterns', function() {
    const config = parse('Host foo "!*.bar"  "baz ham"   "foo\\"bar"')

    assert.equal(config[0].type, DIRECTIVE)
    assert.equal(config[0].param, 'Host')
    assert.ok(Array.isArray(config[0].value))
    assert.deepEqual(config[0].value.map(({ val }: { val: string }) => val), [
      'foo',
      '!*.bar',
      'baz ham',
      'foo"bar'
    ])
  })

  it('.parse Host with multiple random patterns', function() {
    const config = parse('Host me local    wi*ldcard?  thisVM "two words"')

    assert.equal(config[0].type, DIRECTIVE)
    assert.ok(Array.isArray(config[0].value))
    assert.deepEqual(config[0].value.map(({ val }: { val: string }) => val), [
      'me',
      'local',
      'wi*ldcard?',
      'thisVM',
      'two words'
    ])
  })

  // https://github.com/cyjake/ssh-config/issues/32
  it('.parse Host with trailing spaces', function() {
    const config = parse(`
      Host penlv
        HostName penlv-devbox
        User penlv
    `.replace('penlv\n', 'penlv \n'))

    assert.equal(config[0].type, DIRECTIVE)
    assert.deepEqual(config[0].value, 'penlv')
  })

  // https://github.com/cyjake/ssh-config/issues/131
  it('.parse keyword without an argument', function() {
    assert.throws(() => parse('Host a\n  User \n  HostName x\n'), /^Error: Missing argument for User$/)
    assert.throws(() => parse('Host a\n  User\n  HostName x\n'), /^Error: Missing argument for User$/)
    assert.throws(() => parse('Host'), /^Error: Missing argument for Host$/)
    assert.throws(() => parse('Host \n'), /^Error: Missing argument for Host$/)
    assert.throws(() => parse('Host\n  User a\n'), /^Error: Missing argument for Host$/)
    assert.throws(() => parse('Host ='), /^Error: Missing argument for Host$/)
    assert.throws(() => parse('Host = \t\r\n'), /^Error: Missing argument for Host$/)
    assert.throws(() => parse('Host a\n  ProxyCommand \n'), /^Error: Missing argument for ProxyCommand$/)
    assert.throws(() => parse('Host a\n  SendEnv \n'), /^Error: Missing argument for SendEnv$/)
    assert.throws(() => parse('Match \n'), /^Error: Missing argument for Match$/)
    assert.throws(() => parse('Match = =\n'), /^Error: Missing argument for Match$/)
  })

  it('.parse Host with an empty pattern', function() {
    assert.throws(() => parse('Host ""\n'), /^Error: Empty argument for Host$/)
    assert.throws(() => parse('Host foo ""\n'), /^Error: Empty argument for Host$/)
    assert.throws(() => parse('Host "" foo\n'), /^Error: Empty argument for Host$/)
    assert.throws(() => parse('host = ""\n  User a\n'), /^Error: Empty argument for host$/)
  })

  it('.parse parameter and value separated with tab', function() {
    /**
     * Host foo
     *   HostName example.com
     */
    const config = parse('Host\tfoo\n\tHostName\texample.com')

    assert.deepEqual(config[0], {
      type: 1,
      param: 'Host',
      separator: '\t',
      value: 'foo',
      before: '',
      after: '\n',
      config: new SSHConfig({
        type: 1,
        param: 'HostName',
        separator: '\t',
        value: 'example.com',
        before: '\t',
        after: ''
      })
    })
  })

  it('.parse config with extra blank lines', function() {
    const config = parse(`
      IdentityFile ~/.ssh/id_rsa

      Host ness
        HostName lochness.com
    `)
    assert.deepEqual(config.find({ Host: 'ness' }), {
      type: 1,
      param: 'Host',
      separator: ' ',
      value: 'ness',
      before: '      ',
      after: '\n',
      config: new SSHConfig({
        type: 1,
        param: 'HostName',
        separator: ' ',
        value: 'lochness.com',
        before: '        ',
        after: '\n    '
      })
    })
  })

  it('.parse standalone match criteria', function() {
    const config = parse(`
      Match all canonical final
    `)
    const match = config.find((line: Line) => line.type === DIRECTIVE && line.param === 'Match')
    assert.ok(match)
    assert.ok('criteria' in match)
    assert.deepEqual(match.criteria, {
      all: [],
      canonical: [],
      final: [],
    })
  })

  // https://github.com/cyjake/ssh-config/issues/58
  it('.parse match criteria', function() {
    const config = parse(`
      Match exec "/Users/me/onsubnet --not 192.168.1." final host docker
        ProxyJump exthost
        Hostname 192.168.1.10
        User user1
        Port 22

      Host docker
        Hostname docker
    `)
    const match = config.find((line: Line) => line.type === DIRECTIVE && line.param === 'Match')
    assert.ok(match)
    assert.ok('criteria' in match)
    assert.deepEqual(match.criteria, {
      exec: '/Users/me/onsubnet --not 192.168.1.',
      host: 'docker',
      final: [],
    })
  })

  // https://github.com/cyjake/ssh-config/issues/73
  it('.parse match with comments', function() {
    const config = parse(`
      # CLOUDFLARE SETUP https://URL_REDACTED
      Match all # CLOUDFLARE SETUP
        Include /Users/mtovino/.ssh/cloudflare/config # CLOUDFLARE SETUP
    `)
    const match = config.find((line: Line) => line.type === DIRECTIVE && line.param === 'Match')
    assert.ok(match)
    assert.ok('criteria' in match)
    assert.deepEqual(match.criteria, {
      all: [],
    })
    assert.deepEqual(match.config.find((entry: Line) => 'param' in entry && entry.param === 'Include'), {
      after: ' # CLOUDFLARE SETUP\n    ',
      before: '        ',
      param: 'Include',
      separator: ' ',
      type: 1,
      value: '/Users/mtovino/.ssh/cloudflare/config',
    })
  })

  // https://github.com/cyjake/ssh-config/issues/74
  it('.parse match host=', function() {
    const config = parse(`
      Match host=*.ligo-*.caltech.edu
        User albert.einstein
    `)
    const match = config.find((line: Line) => line.type === DIRECTIVE && line.param === 'Match')
    assert.ok(match)
    assert.ok('criteria' in match)
    assert.deepEqual(match.criteria, {
      host: '*.ligo-*.caltech.edu',
    })
  })

  // https://github.com/cyjake/ssh-config/issues/79
  it('.parse with # within value', () => {
    const config = parse(`
      Host name#with#hash
        HostName localhost
    `)
    assert.equal(config.length, 1)
    assert.equal(config[0].type, LineType.DIRECTIVE)
    assert.equal(config[0].value, 'name#with#hash')
  })

  // https://github.com/cyjake/ssh-config/issues/120
  it('.parse Include with multiple paths', function() {
    const config = parse('Include ~/.ssh/configs/* ~/.ssh/other')
    assert.equal(config[0].type, DIRECTIVE)
    assert.equal(config[0].param, 'Include')
    assert.deepEqual(config[0].value, [
      { val: '~/.ssh/configs/*', separator: ' ', quoted: false },
      { val: '~/.ssh/other', separator: ' ', quoted: false },
    ])
    assert.equal(SSHConfig.stringify(config), 'Include ~/.ssh/configs/* ~/.ssh/other')
  })

  // https://github.com/cyjake/ssh-config/issues/120
  it('.parse Include with quoted paths', function() {
    const config = parse('Include "~/spaced folder/first" "~/second"')
    assert.deepEqual(config[0].value, [
      { val: '~/spaced folder/first', separator: ' ', quoted: true },
      { val: '~/second', separator: ' ', quoted: true },
    ])
    assert.equal(SSHConfig.stringify(config), 'Include "~/spaced folder/first" "~/second"')
  })

  it('.parse directive value with trailing comment', function() {
    const config = parse(`
      Host example
        HostName example.com # trailing comment
    `)
    const section = config.find((line: Line) => line.type === DIRECTIVE && line.param === 'Host')
    assert.ok(section && 'config' in section)
    const hostname = section.config.find((line: Line) => line.type === DIRECTIVE && line.param === 'HostName')
    assert.equal(hostname?.value, 'example.com')
  })

  // https://github.com/cyjake/ssh-config/issues/120
  it('.parse Include with single path keeps string value', function() {
    const config = parse('Include "~/.ssh/my config"')
    assert.equal(config[0].value, '~/.ssh/my config')
    assert.equal(SSHConfig.stringify(config), 'Include "~/.ssh/my config"')
  })

  // https://github.com/cyjake/ssh-config/issues/103
  it('.parse Buffer input', async function() {
    const text = await readFixture('config')
    const buffer = Buffer.from(text, 'utf-8')
    const configFromBuffer = parse(buffer)
    const configFromString = parse(text)

    assert.deepEqual(configFromBuffer, configFromString)
  })
})
