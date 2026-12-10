---
title: "Vibe Harder: An ACP Harness for my AI Workflow"
format: markdown
draft: false
categories:
  - Software Development
  - AI Harnesses
github: https://github.com/isaiahpettingill/vibe-harder
project: https://github.com/isaiahpettingill/agent-wrangler
cover: /media/mianshahzadraza-code-2434271-1920-7cf0d3bd9d62.jpg
date: 2026-12-10
license: 0BSD
---

I generate a *lot* of AI-written code and it gets hard to manage at scale. 

I also use multiple AI providers at work and multiple agent harnesses, including OpenCode, Pi, Claude Code, and Codex. I'm constantly updating the way I use AI to code as new models come out, I discover and build new tooling, and the nature of my projects shifts. It becomes unwieldy to manage global rules files, keep track of running CLI sessions, and stay on task/keep agents on task.

To this end, I have built two tools that I want to show off today. I know there are a lot of tools out there that do similar things (Such as [Delta](https://delta.dev/) by the Zed team and [Ruler](https://github.com/intellectronica/ruler)) but these ones I've built are adapted specifically to my workflow.

## Vibe Harder

Named after the meme phrase, [Vibe Harder](https://github.com/isaiahpettingill/vibe-harder) does exactly what it says: Generate better AI code and faster. So I put in some tokens and effort and made this bad boy with .NET NativeAOT + Avalonia, ACP wrappers for coding agents, and some other fancy features.

**Screenshot of Vibe Harder**

![image.png](/media/image-64640dad15f8.png)

A few features include

- Automatic PR tracking
- Automatic classification of model outputs with D1-omni-600M to see if the agent completed the task I gave it
- Tunable controls over agent sandboxes and permissions
- A unified interface for all my agent providers
- Scheduled messages and repeating scheduled tasks
- Easy access into internal IDs of chats and ability to copy all chat contents
- Bare minimum memory usage
- Remote access from Android (Over secure tailnet)
- Semiautomatic updates from GitHub releases
- Opt-in reminders to look at something far away
- Inline markdown and diagram visualization
- Automatic WSL &lt;-&gt; Windows Bridging &amp; Multi-Distro WSL Support
- Workarounds for known issues with Codex, Claude, and OpenCode and their respective ACP clients
- And more

I keep that bad boy updated to support all the latest features of the underlying agent harnesses.

## Agent Wrangler

[Agent Wrangler](https://github.com/isaiahpettingill/vibe-harder) is a simple Go CLI with installable skills that takes over all global rules management for my agents. The skill has the agent keep track of things that I tell it (global rules, preferences, and repo-specific preferences that I don't necessarily want to commit). The tool is very simple, but combined with Vibe Harder, I get a lot more done in a day and repeat myself less often. I have significantly reduced the amount of times I have to remember to prompt my agent with repo-specific instructions that go against global rules or just hope it finds the right markdown file on my machine. I haven't measured it, but I'm hoping this is saving some tokens also.

## A Note about Decision Models

Vibe Harder includes optional decision model integrations that run on local compute to keep agents working when they come back with unfinished work that they could have completed. This is still alpha-quality classification, but it addressed a known issue with the GPT-6.1 series of models where they would repeatedly come back having done a small slice of work and report what is left. The classifier determines if the models did that and deterministic code prompts the agent to continue if it did that.

## Conclusion

These tools won't work for everyone, but they sure save me a lot of time. Hopefully at the very least it inspires you to think outside the box when you set up your AI tooling. Whether you code something new like I did or find a tool that works for you, remember that the only limit is your imagination.
