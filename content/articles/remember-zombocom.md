---
title: Remember ZomboCom?
format: markdown
draft: false
movedFrom: projects
categories:
  - nostalgia
  - NPU inference
cover: https://imgs.xkcd.com/comics/1999.png
project: https://isaiahpettingill.github.io/zombo/
---

Remember zombo.com? You could do anything on that website [until recently](https://www.webdesignmuseum.org/gallery/zombo-com-1999). I wanted my website to have the same charm, but I don't have a sexy, culturally ambiguous accent or a cool 90s synth pad, so I had to get creative.

## Background

A lot of newer PCs ship with integrated NPUs. I happen to own two computers that have an integrated intel NPU in their Core Ultra 7 and Core Ultra 9 processor sets.

Like many of you (if you're reading this article), I wondered what the heck you're supposed to do with one of those.

So I went down the rabbit hole of using OpenVINO to try and do useful tasks.

Here are a few tasks that worked:

1. Audio generation with Kokoro 82M
2. Running BERT style small text models for classification

A few things that don't:

1. LLMs are very slow or don't run at all. Even CPU/iGPU was better
2. LiquidAI decision models run better on GPU or CPU

## Back to ZomboCom

So I used my NPU to generate the audio for my ZomboCom knockoff and spun up a quick CSS animation to go along with it. I snagged a public domain 90s synth clip from a random website and layered it in the background with ffmpeg.

The audio generation is fast enough that it could replace Microsoft David (and sounds better, honestly). It doesn't match up with nicer speech models. I tried a number of approaches, but ended up using [VinoSpeak](https://github.com/karanshukla/vinoSpeak/tree/main), an open source engine for using OpenVINO NPUs.

```python
synth = SplitKokoro("NPU", model_dir=short_model(root / "model"))
audio = synth.synthesize(
    "Uélcom,",
    voice="em_alex",
    language="es",
    speed=0.74,
)
sf.write("welcome.wav", audio.samples, audio.sample_rate)
```

```sh
uv run --no-project --python 3.13 --with vinospeak==1.1.0 \
  python /tmp/zombo-npu-preview/zombo_npu.py \
  ~/Downloads/594127__voxlab__90s-vowel-chord-pad-sphere.wav \
  -o welcome-npu.mp3
```

Play the welcome loop in the embedded ZomboClone below.

{{< iframe "/zombo/index.html" "ZomboClone" >}}
