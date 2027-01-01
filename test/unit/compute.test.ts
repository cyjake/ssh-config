import { strict as assert } from 'node:assert'
import { afterEach, describe, it } from 'node:test'
import SSHConfig from '../../src/ssh-config.ts'
import os from 'node:os'
import sinon from 'sinon'
import { readFixture } from '../helpers.ts'

describe('compute', function() {
  afterEach(function() {
    sinon.restore()
  })

  it('.compute by Host', async function() {
    const config = SSHConfig.parse(await readFixture('config'))
    const opts = config.compute('tahoe2')

    assert(opts.User === 'nil')
    assert.deepEqual(opts.IdentityFile, ['~/.ssh/id_rsa'])

    // the first obtained parameter value will be used. So there's no way to
    // override parameter values.
    assert.equal(opts.ServerAliveInterval, '80')

    // the computed result is flat on purpose.
    assert.deepEqual(config.compute('tahoe1'), {
      Compression: 'yes',
      ControlMaster: 'auto',
      ControlPath: '~/.ssh/master-%r@%h:%p',
      Host: 'tahoe1',
      HostName: 'tahoe1.com',
      IdentityFile: [
        '~/.ssh/id_rsa'
      ],
      ProxyCommand: 'ssh -q gateway -W %h:%p',
      ServerAliveInterval: '80',
      User: 'nil',
      ForwardAgent: 'true',
    })
  })

  it('.compute by Host with globbing', async function() {
    const config = SSHConfig.parse(`
      Host example*
        HostName example.com
        User simon
    `)

    assert.deepEqual(config.compute('example1'), {
      Host: 'example*',
      HostName: 'example.com',
      User: 'simon'
    })
  })

  it('.compute by Host with multiple patterns', async function() {
    const config = SSHConfig.parse(`
      Host foo "*.bar" "baz ham"
        HostName example.com
        User robb
    `)

    for (const host of ['foo', 'foo.bar', 'baz ham']) {
      assert.deepEqual(config.compute(host), {
        Host: [
          'foo',
          '*.bar',
          'baz ham',
        ],
        HostName: 'example.com',
        User: 'robb'
      })
    }
  })

  it('.compute by Host does not split a pattern at commas', function() {
    // Host patterns are separated by whitespace only, unlike Match host
    const config = SSHConfig.parse(`
      Host tahoe,lahaina
        User jane
    `)
    assert.equal(config.compute('tahoe').User, undefined)
    assert.equal(config.compute('lahaina').User, undefined)
  })

  /**
   * - https://github.com/cyjake/ssh-config/issues/19
   * - https://github.com/microsoft/vscode-remote-release/issues/612
   * - https://en.wikibooks.org/wiki/OpenSSH/Cookbook/Proxies_and_Jump_Hosts#Recursively_Chaining_an_Arbitrary_Number_of_Hosts
   */
  it('.compute by Host with chaining hosts', async function() {
    const config = SSHConfig.parse(`
      Host *+*
        ProxyCommand ssh -W $(echo %h | sed 's/^.*+//;s/^\\([^:]*$\\)/\\1:22/') $(echo %h | sed 's/+[^+]*$//;s/\\([^+%%]*\\)%%\\([^+]*\\)$/\\2 -l \\1/;s/:\\([^:+]*\\)$/ -p \\1/')
    `)

    for (const host of ['host1+host2', 'host1:2022+host2:2224']) {
      const result = config.compute(host)
      assert(result)
      assert(result.hasOwnProperty('ProxyCommand'))
    }
  })

  it('.compute By Host with canonical domains', async function() {
    const config = SSHConfig.parse(`
      Host www.example.com
        ServerAliveInterval 60
        ServerAliveCountMax 2

      Host www
        User matthew
        CanonicalizeHostName yes
        CanonicalDomains example.notfound example.com
    `)

    const result = config.compute('www')
    assert.ok(result)
    assert.equal(result.ServerAliveCountMax, '2')
  })

  it('.compute By Host with canonical domains', async () => {
    const config = SSHConfig.parse(`
      Host www.example.net
        ServerAliveInterval 60
        ServerAliveCountMax 2

      Host *
        User matthew
        CanonicalizeHostName yes
        CanonicalDomains example.net example.com
    `)

    const result = config.compute('www')
    assert.ok(result)
    assert.equal(result.ServerAliveCountMax, '2')
  })

  it('.compute By Host with multiple values', async () => {
    const config = SSHConfig.parse(`
      Host example.com example.me
        HostName example-inc.com
    `)

    const result = config.compute('example.me')
    assert.ok(result)
    assert.equal(result.HostName, 'example-inc.com')
  })

  it('.compute adds up SendEnv from every matching line', function() {
    const config = SSHConfig.parse(`
      Host tahoe
        SendEnv LANG LC_*
        SendEnv GIT_*

      Host *
        SendEnv -LC_*
        SendEnv EDITOR
    `)
    // a `-` pattern removes the names added before it
    assert.deepEqual(config.compute('tahoe').SendEnv, ['LANG', 'GIT_*', 'EDITOR'])
    assert.deepEqual(config.compute('lahaina').SendEnv, ['EDITOR'])
  })

  it('.compute requires one character for ? in SendEnv removals', function() {
    const config = SSHConfig.parse(`
      SendEnv LANG LANGX LANGXX
      SendEnv -LANG?
    `)
    assert.deepEqual(config.compute('tahoe').SendEnv, ['LANG', 'LANGXX'])
  })

  it('.compute combines SendEnv spellings under the first matching key', function() {
    const config = SSHConfig.parse(`
      SENDENV LANG lang
      SendEnv EDITOR
      sendenv -LANG
    `)
    assert.deepEqual(config.compute('tahoe'), { SENDENV: ['lang', 'EDITOR'] })
    assert.deepEqual(config.compute('tahoe', { ignoreCase: true }), { sendenv: ['lang', 'EDITOR'] })
  })

  it('.compute by Match host', async function() {
    const config = SSHConfig.parse(`
      Match host tahoe1
        HostName tahoe.com

      Match host tahoe2
        HostName tahoe.org
    `)
    const result = config.compute('tahoe1')
    assert.ok(result)
    assert.equal(result.HostName, 'tahoe.com')
    assert.equal(result.Match, undefined)
  })

  it('.compute by Match exec', async function() {
    const config = SSHConfig.parse(`
      Match exec "return 1" host tahoe1
        HostName tahoe.com

      Match exec "return 0" host tahoe1
        HostName tahoe.local
    `)
    const result = config.compute('tahoe1')
    assert.ok(result)
    assert.equal(result.HostName, 'tahoe.local')
  })

  it('.compute can skip Match exec', async function() {
    const config = SSHConfig.parse(`
      Host tahoe1
        User nil

      Match exec "return 0" host tahoe1
        HostName tahoe.local

      Match host tahoe1
        Port 2222
    `)
    const result = config.compute('tahoe1', { matchExec: false })
    assert.ok(result)
    assert.equal(result.User, 'nil')
    assert.equal(result.HostName, undefined)
    assert.equal(result.Port, '2222')
  })

  it('.compute by Match host and user', async function() {
    const config = SSHConfig.parse(`
      Match host tahoe1 user foo
        HostName tahoe.com

      Match host tahoe1 user bar
        # comment
        HostName tahoe.org

      IdentityFIle /path/to/key
    `)
    const result = config.compute({ Host: 'tahoe1', User: 'bar' })
    assert.ok(result)
    assert.equal(result.HostName, 'tahoe.org')
    assert.equal(result.Match, undefined)
  })

  it('.compute by explicit user', async function() {
    const config = SSHConfig.parse(`
      User wrong
    `)
    const result = config.compute({ Host: 'tahoe1', User: 'bar' })
    assert.ok(result)
    assert.equal(result.User, 'bar')
  })

  it('.compute by Match host uses HostName', async function() {
    const config = SSHConfig.parse(`
      Host tahoe
        HostName tahoe.com

      # Host does not use HostName until the second pass
      Host *.com
        ProxyJump wrong.proxy.com

      Match host *.com
        ProxyJump proxy.com
    `)
    const result: Record<string, string | string[]> = config.compute({ Host: 'tahoe' })
    assert.ok(result)
    assert.equal(result.HostName, 'tahoe.com')
    assert.equal(result.ProxyJump, 'proxy.com')
  })

  it('.compute by Match host expands %h and %% in HostName', function() {
    const config = SSHConfig.parse(`
      Host tahoe
        HostName %h.com

      Match host tahoe.com
        ProxyJump proxy.com

      Match final

      Host tahoe.com
        User jane

      Host lahaina
        HostName %%h.%h

      Match host %h.lahaina
        Port 2222
    `)
    const result = config.compute('tahoe')
    // HostName is returned as written
    assert.equal(result.HostName, '%h.com')
    assert.equal(result.ProxyJump, 'proxy.com')
    // the final pass matches Host against the expanded HostName
    assert.equal(result.User, 'jane')
    assert.equal(config.compute('lahaina').Port, '2222')
  })

  it('.compute keeps the hostname fixed during the final pass', function() {
    const config = SSHConfig.parse(`
      Match final
        HostName %h.example

      Match final host dev.example
        Port 2222

      Match final host dev
        Port 3333
    `)
    assert.equal(config.compute('dev').Port, '3333')
  })

  it('.compute matches Host against the lowercased hostname in the final pass', function() {
    const config = SSHConfig.parse(`
      Host dev
        HostName %h.EXAMPLE

      Match final

      Host dev.EXAMPLE
        Port 2222

      Host dev.example
        Port 3333
    `)
    const result = config.compute('dev')
    assert.equal(result.Port, '3333')
    // HostName is returned as written
    assert.equal(result.HostName, '%h.EXAMPLE')
  })

  it('.compute by Match with lowercase hostname and user', async function() {
    const config = SSHConfig.parse(`
      Host tahoe
        hostname tahoe.com
        user jane

      Match host tahoe.com user jane
        ProxyJump proxy.com

      Match user bar
        ProxyJump wrong.proxy.com
    `)
    assert.equal(config.compute('tahoe').ProxyJump, 'proxy.com')
    // the first one wins
    assert.equal(config.compute({ Host: 'tahoe', User: 'bar' }).ProxyJump, 'wrong.proxy.com')
  })

  it('.compute by negated Match criteria', async function() {
    const config = SSHConfig.parse(`
      Match !host tahoe1 user foo
        ProxyJump not-tahoe1.proxy.com

      Match host tahoe* !host tahoe2
        ProxyJump tahoe1.proxy.com

      Match !final
        Port 1022

      Match !tagged foo
        Compression yes
    `)
    const result = config.compute({ Host: 'tahoe1', User: 'foo' })
    assert.equal(result.ProxyJump, 'tahoe1.proxy.com')
    assert.equal(result.Port, '1022')
    // not supported
    assert.equal(result.Compression, undefined)
    assert.equal(config.compute({ Host: 'tahoe2', User: 'foo' }).ProxyJump, 'not-tahoe1.proxy.com')
    assert.equal(config.compute({ Host: 'tahoe2', User: 'bar' }).ProxyJump, undefined)
  })

  it('.compute matches host and originalhost case-insensitively', function() {
    const config = SSHConfig.parse(`
      Match !host EXAMPLE.COM
        Port 2222
      Match !originalhost EXAMPLE.COM
        Compression yes
      Match host EXAMPLE.COM originalhost EXAMPLE.COM !user ALICE
        ProxyJump jump
    `)
    const result = config.compute({ Host: 'example.com', User: 'alice' })
    assert.equal(result.Port, undefined)
    assert.equal(result.Compression, undefined)
    assert.equal(result.ProxyJump, 'jump')
  })

  it('.compute by repeated Match criteria', async function() {
    const config = SSHConfig.parse(`
      Match !user foo !user bar
        ProxyJump proxy.com

      Match host tahoe* host *1
        Port 1022
    `)
    assert.equal(config.compute({ Host: 'tahoe1', User: 'foo' }).ProxyJump, undefined)
    assert.equal(config.compute({ Host: 'tahoe1', User: 'bar' }).ProxyJump, undefined)
    assert.equal(config.compute({ Host: 'tahoe1', User: 'baz' }).ProxyJump, 'proxy.com')
    assert.equal(config.compute('tahoe1').Port, '1022')
    assert.equal(config.compute('tahoe2').Port, undefined)
    assert.equal(config.compute('other1').Port, undefined)
  })

  it('.compute uses edited Match criteria', function() {
    const config = SSHConfig.parse(`
      Match host old !user foo !user bar
        Port 2222
    `)
    const section = config.find(line => 'criteria' in line)
    assert.ok(section && 'criteria' in section)
    // unedited: both repeated !user criteria count
    assert.equal(config.compute({ Host: 'old', User: 'bar' }).Port, undefined)

    section.criteria.host = [{ val: 'new', separator: '' }]
    assert.equal(config.compute({ Host: 'new', User: 'baz' }).Port, '2222')
    assert.equal(config.compute({ Host: 'old', User: 'baz' }).Port, undefined)

    assert.equal(config.compute({ Host: 'new', User: 'foo' }).Port, undefined)
    assert.equal(config.compute({ Host: 'new', User: 'bar' }).Port, undefined)

    delete section.criteria['!user']
    assert.equal(config.compute({ Host: 'new', User: 'bar' }).Port, '2222')
  })

  it('.compute uses the criteria of a Match section built by hand', function() {
    const parsed = SSHConfig.parse(`
      Match host old
        Port 2222
    `)
    const section = parsed.find(line => 'criteria' in line)
    assert.ok(section && 'criteria' in section)
    const config = new SSHConfig({ ...section, criteria: { host: 'new' } })
    assert.equal(config.compute('new').Port, '2222')
    assert.equal(config.compute('old').Port, undefined)

    // a value that does not parse is left to the criteria map
    const bare = new SSHConfig({ ...section, value: 'host', criteria: { host: 'new' } })
    assert.equal(bare.compute('new').Port, '2222')
  })

  it('.compute does not ask for a final pass for Match !final', function() {
    const config = SSHConfig.parse(`
      Host alias
        HostName canonical.example

      Match !final
        Compression yes

      Host canonical.example
        Port 2222
    `)
    const result = config.compute('alias')
    assert.equal(result.Compression, 'yes')
    assert.equal(result.Port, undefined)
  })

  it('.compute asks for a final pass even when an earlier criterion fails', function() {
    const config = SSHConfig.parse(`
      Host alias
        HostName canonical.example

      Match !originalhost alias final
        Compression yes

      Host canonical.example
        Port 2222
    `)
    const result = config.compute('alias')
    assert.equal(result.Compression, undefined)
    assert.equal(result.Port, '2222')
  })

  it('.compute by Match all and localuser', function() {
    const config = SSHConfig.parse(`
      Match all
        Port 2222

      Match localuser test-local-user
        Compression yes
    `)
    sinon.stub(os, 'userInfo').returns({ ...os.userInfo(), username: 'test-local-user' })
    const result = config.compute({ Host: 'alias', User: 'remote-user' })
    assert.equal(result.Port, '2222')
    assert.equal(result.Compression, 'yes')
  })

  it('.parse rejects a Match criterion without its value', function() {
    assert.throws(() => SSHConfig.parse('Match host'), /Missing value for match criteria host/)
  })

  it('.compute by Match exec in sh', async function() {
    const config = SSHConfig.parse(`
      Match exec "true"
        HostName tahoe.com

      Match !exec "true"
        Port 1022

      Match !exec "kill -9 $$"
        Compression yes
    `)
    const result = config.compute('tahoe1')
    assert.equal(result.HostName, 'tahoe.com')
    assert.equal(result.Port, undefined)
    assert.equal(result.Compression, undefined)
  })

  it('.compute can skip negated Match exec', async function() {
    const config = SSHConfig.parse(`
      Match !exec "return 1" host tahoe1
        HostName tahoe.com
    `)
    assert.equal(config.compute('tahoe1').HostName, 'tahoe.com')
    assert.equal(config.compute('tahoe1', { matchExec: false }).HostName, undefined)
  })

  it('.compute with Match final does second pass with HostName', async function() {
    const config = SSHConfig.parse(`
      Match final

      Host tahoe
        HostName tahoe.com

      Host *.com
        ProxyJump proxy.com
    `)
    const result: Record<string, string | string[]> = config.compute({ Host: 'tahoe' })
    assert.ok(result)
    assert.equal(result.HostName, 'tahoe.com')
    assert.equal(result.ProxyJump, 'proxy.com')
  })

  it('.compute with os.userInfo() throwing SystemError should have fallback', async () => {
    const mock = sinon.mock(os)
    mock.expects('userInfo').throws(new Error('user has no username or homedir'))
    const config = SSHConfig.parse('')
    const result = config.compute({ Host: 'tahoe' })
    assert.ok(result)
  })

  it('.compute should fallback to process.env.USERNAME on Windows', async () => {
    const mock = sinon.mock(os)
    mock.expects('userInfo').throws(new Error('user has no username or homedir'))
    const originEnv: Record<string, string> = {}
    for (const [key, value] of Object.entries({ USER: undefined, USERNAME: 'test' })) {
      if (process.env[key] != null) {
        originEnv[key] = process.env[key]
        process.env[key] = value
      }
    }
    try {
      const config = SSHConfig.parse('')
      const result = config.compute({ Host: 'tahoe' })
      assert.ok(result)
    } finally {
      for (const [key, value] of Object.entries(originEnv)) {
        process.env[key] = value
      }
    }
  })

  it('.compute should default username to empty string if failed to get from env', async () => {
    const mock = sinon.mock(os)
    mock.expects('userInfo').throws(new Error('user has no username or homedir'))
    const originEnv: Record<string, string> = {}
    for (const key of ['USER', 'USERNAME']) {
      if (process.env[key] != null) {
        originEnv[key] = process.env[key]
        process.env[key] = undefined
      }
    }
    try {
      const config = SSHConfig.parse('')
      const result = config.compute({ Host: 'tahoe' })
      assert.ok(result)
    } finally {
      for (const [key, value] of Object.entries(originEnv)) {
        process.env[key] = value
      }
    }
  })

  it('.compute should preserve separators in multi-value directives', async () => {
    const config = SSHConfig.parse(`
      Host YYYY
        HostName YYYY
        IdentityFile ~/.ssh/id_rsa
        StrictHostKeyChecking no
        UserKnownHostsFile /dev/null
        ProxyCommand ssh -i ~/.ssh/id_rsa -W %h:%p -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null XXX@ZZZ
        User XXX
    `)

    const result: Record<string, string | string[]> = config.compute({ Host: 'YYYY' })
    assert.equal(result.ProxyCommand, 'ssh -i ~/.ssh/id_rsa -W %h:%p -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null XXX@ZZZ')
  })

  it('.compute should preserve quotes in multi-value directives', async () => {
    const config = SSHConfig.parse(`
      Host YYYY
        HostName YYYY
        IdentityFile ~/.ssh/id_rsa
        StrictHostKeyChecking no
        UserKnownHostsFile /dev/null
        ProxyCommand "/foo/bar - baz/proxylauncher.sh" "/some/param with space"
        User XXX
    `)
    const result: Record<string, string | string[]> = config.compute({ Host: 'YYYY' })
    assert.equal(result.ProxyCommand, '"/foo/bar - baz/proxylauncher.sh" "/some/param with space"')
  })

  it('.compute should preserve KnownHostsCommand arguments', async () => {
    const config = SSHConfig.parse(`
      Host *.sbx
        KnownHostsCommand "/opt/homebrew/bin/sbx" ssh known-hosts %H
    `)

    const result = config.compute({ Host: 'example.sbx' })
    assert.equal(result.KnownHostsCommand, '"/opt/homebrew/bin/sbx" ssh known-hosts %H')
  })

  describe('compute with ignoreCase', function() {
    it('.compute with ignoreCase: true should normalize directive names to lowercase', async function() {
      const config = SSHConfig.parse(`
        Host example
          hOsTnaME 1.2.3.4
          USER admin
          PoRt 22
      `)

      const result = config.compute('example', { ignoreCase: true })

      assert.equal(result.hostname, '1.2.3.4')
      assert.equal(result.user, 'admin')
      assert.equal(result.port, '22')
    })

    it('.compute with ignoreCase: true should normalize Host directive to lowercase', async function() {
      const config = SSHConfig.parse(`
        HOST example
          HostName example.com
      `)

      const result = config.compute('example', { ignoreCase: true })

      assert.equal(result.host, 'example')
      assert.equal(result.hostname, 'example.com')
    })

    it('.compute with ignoreCase: true should match HOST case-insensitively', async function() {
      const config = SSHConfig.parse(`
        HOST example
          HostName example.com
      `)

      const result = config.compute({ Host: 'example' }, { ignoreCase: true })

      assert.ok(result)
      assert.equal(result.hostname, 'example.com')
    })

    it('.compute with ignoreCase: true should match Match case-insensitively', async function() {
      const config = SSHConfig.parse(`
        MATCH host example
          HostName example.com
      `)

      const result = config.compute({ Host: 'example' }, { ignoreCase: true })

      assert.ok(result)
      assert.equal(result.hostname, 'example.com')
    })

    it('.compute with ignoreCase: false should preserve original case (default behavior)', async function() {
      const config = SSHConfig.parse(`
        Host example
          hOsTnaME 1.2.3.4
          USER admin
      `)

      const result = config.compute('example', { ignoreCase: false })

      assert.equal(result.hOsTnaME, '1.2.3.4')
      assert.equal(result.USER, 'admin')
    })

    it('.compute without ignoreCase should preserve original case', async function() {
      const config = SSHConfig.parse(`
        Host example
          hOsTnaME 1.2.3.4
          USER admin
      `)

      const result = config.compute('example')

      assert.equal(result.hOsTnaME, '1.2.3.4')
      assert.equal(result.USER, 'admin')
    })

    it('.compute with ignoreCase should work with repeatable directives', async function() {
      const config = SSHConfig.parse(`
        Host example
          IDENTITYFILE ~/.ssh/id_rsa
          IDENTITYFILE ~/.ssh/id_ed25519
      `)

      const result = config.compute('example', { ignoreCase: true })

      assert.deepEqual(result.identityfile, ['~/.ssh/id_rsa', '~/.ssh/id_ed25519'])
    })

    it('.compute with ignoreCase should normalize CanonicalizeHostName and CanonicalDomains', async function() {
      const config = SSHConfig.parse(`
        Host example
          CANONICALIZEHOSTNAME yes
          CANONICALDOMAINS example.com
      `)

      const result = config.compute('example', { ignoreCase: true })

      assert.equal(result.canonicalizehostname, 'yes')
      // CanonicalDomains value is a single string, not an array
      assert.equal(result.canonicaldomains, 'example.com')
    })
  })

})
