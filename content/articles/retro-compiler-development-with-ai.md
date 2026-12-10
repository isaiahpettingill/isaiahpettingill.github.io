---
title: Retro Compiler Development with AI
format: markdown
draft: false
categories:
  - Retro
  - Code Compilation
  - Embedded Hardware
github: https://github.com/isaiahpettingill/ezrac
date: 2026-09-21
cover: /media/108614-2380e0b42c2d.png
license: 0BSD
---

Like many of you, I have a TI calculator from high school that I've also used through college. I specifically have the [TI-84+ CE](https://en.wikipedia.org/wiki/TI-84_Plus_CE_series) model (a notoriously poor design, but standard and accepted by most schools). Fortunately, I have an edition before they removed custom C and Assembly loading, but sadly its too new to have a bootloader exploit. Its from about 2018.

In high school I installed Pac-Man, Geo Dash and other games on it. I toyed with its rudimentary TI-BASIC programming but never really psyched myself up to learn eZ80 assembler or the weird embedded C++ sdk for it. 

Having access to some extra AI compute got me thinking about programming for it, so I made a compiler in Rust that targets the Zilog eZ80: enter [ezrac](https://github.com/isaiahpettingill/ezrac), a novel language, compiler, and macro assembler for the eZ80 and related microchips (especially those with a weird memory bus or unusual bitness/endianness).

A few features make it more ideal for these systems:

- Primitives for interacting with I/O ports (like the (e)z(1)80 chips have, or the Intel 8080/8085)
- Native 20 and 24 bit pointers on supported hardware (ALU mode on eZ80, memory bus on m68k, and others)
- Conditional compilation
- Inline assembly
- Direct stack access and no heap assumptions
- Unambiguous data types and memory model
- No undefined behavior other than that of the underlying CPU target
- Primitives for creating SDKs with different compiled program layouts, such as tape, cartridge, COM, raw binary, Intel Hex
- Primitives for ROM banking
- Specialized optimizations for old and tiny microchips

I found the calculator's graphics API unpleasant to code against even with my new programming language, so I branched into other chips and systems, mostly Z80-adjacent. A few systems with varying levels of support and SDKs:

- CP/M (Z80, 8080/5)
- Agon Light (eZ80)
- Arduino atmega chips
- TI-84/83/84+ CE Calculators
- Commodore 64 (NEC 6502)
- GameBoy / GameBoy Color (Z80-like)
- NES (macro assembler only)
- DCPU-16 (0x10c)
- TI-99/4A (weird 16-bit chip)
- 8086 Real Mode (MS DOS) -- including a 32-bit DGJPP DOS version of the compiler itself.
- And a number of other chips and alpha quality sdks

I used it to build some demos mostly and to build a [small libretro core](https://github.com/isaiahpettingill/ez180N) to test its eZ80 capabilities with some tiny games.

All in all, not a super useful project, but it is a testament to how powerful AI development is getting. If you're into retrocomputing or building programs on these systems, knock yourself out, its open source.

### FAQ

If anyone asked me questions about this, this is what I think they'd ask:

#### Q: 

Why the name?

#### A:

Wait, you're interested in my super niche project? Its named after my brother, Ezra. Let me tell you about...

#### Q: 

No I just wondered about the name, not the project

#### A:

Oh. \*sigh\*
