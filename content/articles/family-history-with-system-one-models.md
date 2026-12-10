---
title: Family History with System One Models (Part 1)
format: markdown
draft: false
categories: []
github: https://github.com/isaiahpettingill/LegacyFamilyTreeReaderScripts
date: 2026-12-07
cover: /media/jamesdemers-antique-books-101577-1920-d0090688f198.jpg
---

## Background

My wife's grandparents recently sent us some thumb drives full of family records and photos and asked if we would help them upload the relevant contents to FamilySearch and the family's shared Ancestry.

As the resident computer nerd, I took the job upon myself. All of their data was a dump from Legacy 9 family history software. I tried installing Legacy on Wine, but that ended up being a buggy mess, so I built a converter (which I open-sourced) to convert the legacy family tree ADO database to SQLite and reshape the data and relabel cryptic internal fields so its easier to work with.

## Technology

Probably the most useful AI I've ever run on my local hardware is Liquid AI's D1 series of decision models. Liquid AI's LLMs (LFM series) are not very good at reasoning or typical LLM tasks, but people have been using them for more structured tasks like classification and decision making. Liquid took a hint from TypeSafe and built a series of system one decision models that proceeded to top all the benchmarks. 

I've found them especially good for both text and visual reasoning, so I figured I'd apply them to family history as well

## Basic Flow

```mermaid
flowchart LR
    A["Legacy Database<br/>FDB or MDB"] --> B["Legacy extractor<br/>mdb-tables + mdb-export"]
    B --> C["Normalized SQLite"]
    C --> D["Local AI review<br/>Duplicates, relationships, GLiNER extraction,<br/>and note attribution"]
    D --> E["Reviewed SQLite<br/>Working database"]
    E --> F["DuckDB warehouse<br/>Analytics snapshot"]
```

I found that Liquid AI d1-600M does a great job at labeling duplicates based on all the available data. GLiNER is good for extracting preset fields from unstructured notes.

My dataset went from 27,806 Legacy person records to 27,574 proposed person profiles in the local warehouse. That’s 232 fewer profile IDs after grouping likely duplicates. The original Legacy records are still preserved.


| Measure          | Before                                                              | After                                                                   |
| ---------------- | -------------------------------------------------------------------: | -----------------------------------------------------------------------: |
| People           | 27,806 Legacy records                                               | 27,574 proposed profiles                                                |
| Duplicate review | 296 pairs listed by Legacy                                          | 1,895 pairs assessed, 261 retained as likely duplicates                 |
| Life events      | Vital dates, marriages, and events stored in separate Legacy tables | 47,518 structured events plus 6,751 text-derived candidates             |
| Searchable text  | Notes, citations, and documents stored separately                   | 39,934 source-text records and 103,515 labeled entity mentions          |
| Note attribution | Notes filed under profile owners                                    | 2,445 passages reviewed, with 270 proposed links to a different profile |
| Research queues  | Raw Legacy records                                                  | 2,689 obituary hints and 6,986 people queued for FamilySearch review    |


The DuckDB warehouse holds 19 analytics tables with the transformed data.

### Bottom Line

This has saved me tons of manual labelling work. Some lower confidence decisions will require review and I'm going to have to tune the flow to decide which facts are best supported by sources, but this is going to be a big deal for Family History as a practice. Using cheap, fast decision models to flag research issues, make quick judgements that are easy for a machine or a human but take a long time in traditional UIs and apps is going to accelerate this work significantly.

I'm looking forward to comparing this with our ancestry GEDCOM export and FamilySearch data. I'll keep you all posted on how that goes.
