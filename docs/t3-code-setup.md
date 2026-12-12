# T3 Code setup: agents that keep running with the laptop closed

I run my coding agents through [T3 Code](https://t3.codes). The T3 server, its providers and most MCP servers live on two homelab boxes. My laptop, phone and browser are thin clients, so I can close the lid and threads keep going. The Mac stays in the loop only for tools that have to run on macOS (iMessage, browser and desktop control), and every action there needs my approval.

## Architecture

```mermaid
flowchart LR
  subgraph Clients
    mac_app[Mac T3 app]
    phone[Phone]
    browser[Browser]
  end
  connect((T3 Connect))
  subgraph Homelab
    dev00["dev00<br/>T3 server + 4 providers + MCPs"]
    dev01["dev01<br/>T3 server + 4 providers + MCPs"]
  end
  mac_env["Mac environment<br/>iMessage, Chrome / macOS control"]

  mac_app --> connect
  phone --> connect
  browser --> connect
  connect --> dev00
  connect --> dev01
  dev00 -. "linked, approval-required" .-> mac_env
  dev01 -. "linked, approval-required" .-> mac_env
```

- **dev00 / dev01:** Debian 12 LXC containers. Each runs `t3code.service` as a systemd user service of a regular user, `t3`, with lingering on, so it starts at boot without a login. `t3` can read and write my work under `/root` (see [Running as a regular user](#running-as-a-regular-user-with-access-to-root)). Each box also runs T3's headless browser for the agents.
- **T3 Connect:** makes each environment reachable from anywhere through a managed tunnel, with no port forwarding or VPN on the boxes. LAN access with pairing codes is also on, as a fallback.
- **Mac:** a linked environment the boxes can delegate to when it's awake. When the lid is closed, it just shows as unreachable.

## Providers: two accounts per agent

Each box has four provider instances: personal and work accounts for both Claude Code and Codex. T3 lets several instances share a driver, and each instance's `homePath` sets `CLAUDE_CONFIG_DIR` or `CODEX_HOME`, so the accounts never share credentials.

`/home/t3/.t3/userdata/settings.json` on each box:

```json
{
  "providerInstances": {
    "claudeAgent": { "driver": "claudeAgent", "displayName": "claude",      "enabled": true,
                     "config": { "binaryPath": "/usr/bin/claude" } },
    "claudeWork":  { "driver": "claudeAgent", "displayName": "claude-work", "enabled": true,
                     "config": { "binaryPath": "/usr/bin/claude", "homePath": "/home/t3/.claude-work" } },
    "codex":       { "driver": "codex", "displayName": "codex",      "enabled": true,
                     "config": { "binaryPath": "/usr/bin/codex", "setupMode": "existing" } },
    "codexWork":   { "driver": "codex", "displayName": "codex-work", "enabled": true,
                     "config": { "binaryPath": "/usr/bin/codex", "setupMode": "existing",
                                 "homePath": "/home/t3/.codex-work" } }
  }
}
```

Sign each account in once, as `t3` on the box (`runuser -u t3 -- bash -l`):

```bash
claude auth login                                     # personal
CLAUDE_CONFIG_DIR=~/.claude-work claude auth login    # work
codex login --device-auth                             # personal
CODEX_HOME=~/.codex-work codex login --device-auth    # work
```

Root keeps symlinks to these folders, so `claude` / `codex` run as root over SSH share the same logins.

The Mac uses the same four instances. There, `homePath` points at the folders my `claude-work` / `codex-work` shell wrappers already use, so the terminal and T3 share logins.

## MCP servers

MCPs come from three places:

| Where | What | Reaches |
|---|---|---|
| `mcpServers` in T3 `settings.json` | Servers T3 hands to **every** provider on that machine (stdio or http) | all 4 providers |
| Claude account connectors | Whatever connectors are enabled on the claude.ai account (Gmail, Drive, Notion, Linear, …) | that Claude account only |
| `codex mcp add --url …` in a `CODEX_HOME` | Remote MCPs with OAuth, per Codex account | that Codex account only |

T3's global entries look like this:

```json
"mcpServers": {
  "shadcn-ui":  { "enabled": true, "transport": { "type": "stdio", "command": "/usr/bin/npx",
                  "args": ["-y", "@jpisnice/shadcn-ui-mcp-server"], "env": [] } },
  "my-http-mcp": { "enabled": true, "transport": { "type": "http", "url": "https://example.com/mcp",
                  "headers": [{ "name": "Authorization", "value": "Bearer …", "sensitive": true }] } }
}
```

Codex connectors go only into the **personal** `CODEX_HOME`, so the work account never sees them. To add one on a headless box:

```bash
codex mcp add linear --url https://mcp.linear.app/mcp
codex mcp login linear --no-browser   # open the URL on any device, approve,
                                      # then paste back the 127.0.0.1 callback URL it lands on
```

This works for Linear, Notion, Canva, Todoist and Exa.

Servers that control the Mac itself (iMessage, Chrome control, AppleScript / "Control your Mac", Desktop Commander) are configured only on the Mac. The boxes reach them through the linked Mac environment.

## Server setup on a box

As root, install the CLI and create the service user:

```bash
npm i -g t3@latest
apt-get install -y acl
useradd -m -s /bin/bash t3
loginctl enable-linger t3          # its user services survive reboots without a login
```

Then, as `t3` (`runuser -u t3 -- bash -l`):

```bash
t3 up --connect --lan --headless   # prints a device-login URL + code; approve it with your T3 account
t3 environment name dev00
t3 status --json                   # service installed, connect enabled
t3 browser setup                   # prepares the host for T3's headless Chrome
```

After editing `settings.json`, restart with `systemctl --user restart t3code.service` (as `t3`).

## Running as a regular user, with access to /root

I started out running T3 as root, which broke two things:

- **Claude Code refuses to start** when T3 launches it in full-access mode (`--dangerously-skip-permissions cannot be used with root/sudo privileges`).
- **Chrome's sandbox can't start as root**, so `t3 browser setup` stops and offers to turn the sandbox off.

Both have a "turn the safety check off" escape hatch (`IS_SANDBOX=1` and `T3CODE_SERVER_BROWSER_SANDBOX=0`). The cleaner fix is a non-root user that can still reach my files. On an existing root install:

```bash
systemctl --user disable --now t3code.service          # stop root's service

# move T3 state + the four logins to t3; root keeps symlinks
for p in .t3 .claude .claude.json .claude-work .codex .codex-work; do
  mv /root/$p /home/t3/$p && ln -s /home/t3/$p /root/$p
done
chown -R t3:t3 /home/t3
sed -i 's#/root/\.\(claude\|codex\)-work#/home/t3/.\1-work#g' /home/t3/.t3/userdata/settings.json

# give t3 read/write on /root, now and for files created later
setfacl -m u:t3:rx /root
find /root -mindepth 1 -maxdepth 1 ! -name .ssh ! -name .gnupg ! -type l -print0 |
  xargs -0 setfacl -R -m u:t3:rwX -m d:u:t3:rwX
```

Then run `t3 up --yes` as `t3`. Moving `.t3` keeps the environment's identity, so the T3 Connect sign-in, paired clients and environment links all carry over with no re-login.

Two things to get right with the ACLs:

- **`/root` itself gets only `rx`.** An ACL entry raises the directory's group bits. If `/root` became group-writable, sshd's `StrictModes` would reject root key logins.
- **`.ssh` and `.gnupg` are excluded** for the same reason.

The trade-off: agents can edit anything in my working tree under `/root` but can't run `apt install` or other root-only commands.

Clients: the T3 app (desktop or mobile) or a browser signed in to the same T3 Connect account sees every environment. For a one-off device, run `t3 pair` on the box to print a pairing QR code.

## Linking the Mac for macOS-only tools

Linked environments are a Labs feature. Turn it on **on both sides** (Settings → Labs, or set `"linkedEnvironmentsEnabled": true` in `settings.json`). Then:

```bash
# on the Mac: mint a short-lived pairing code
t3 pair --label "dev00 link" --ttl 10m

# on each box: link to the Mac's T3 Connect URL
# (shown on the Mac under Settings → Sharing & access → MCP URL, without /mcp)
t3 environment link https://<mac-connect-host> --pairing-code <code> --access approval-required
t3 environment list   # Mac: reachable, access approval-required
```

Agents on the boxes can now hand Mac-only work to the Mac (for example "text X via iMessage"), and every action there waits for approval. Links expire after 30 days. Renew by running the same two commands again. You can revoke a link on the Mac under **Sharing & access → Authorized clients**.

## Gotchas

- **Provider instance ids** must match `^[a-zA-Z_][a-zA-Z0-9_]*$`. Use `claudeWork` as the id and put the hyphenated name in `displayName`.
- **MCP server names** in T3 must match `^[a-z][a-z0-9_-]*$`.
- **Not every remote MCP works with `codex mcp login`.** Slack's endpoint doesn't support dynamic client registration, and Google Workspace needs your own Google Cloud OAuth client. On the Claude side, account connectors cover them.
- **A login can look present but be expired.** A box can still have `.credentials.json` while `claude auth status` reports `loggedIn: false`. T3 marks that provider `unauthenticated`, and running `claude auth login` again fixes it.
- **`t3` as root talks to the wrong place after the move.** Run T3 CLI commands as the service user (`runuser -u t3 -- bash -lc 't3 …'`).
- **The remote login shell matters.** If root's shell is zsh, `for p in "a b" "c d"; do set -- $p` doesn't split words. Wrap remote loops in `bash -c`.
- **T3 Connect tunnels are limited per plan** (3 on mine). Every environment with Connect turned on uses one.
- **`RemoteForward` in `~/.ssh/config`** applies to every ssh to that host. Pass `-o ClearAllForwardings=yes` for scripted ssh so it doesn't collide with an interactive session.
- **Instructions for agents** live in each project as `AGENTS.md` (Codex) plus a one-line `CLAUDE.md` containing `@AGENTS.md`, so both agents read the same instructions.
