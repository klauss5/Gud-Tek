<img src="assets/gud-tek.png" width="126" alt="gud tek">

# Gud Tek

*An experimental project exploring transaction privacy, selective disclosure and data visibility in digital payments.*

## Overview

Gud Tek explores how transaction information can be presented differently depending on the role of the viewer.

The project focuses on minimizing unnecessary data exposure while preserving the information relevant to each participant.

## Core Principles

- **Privacy by default** — minimize the amount of information displayed.
- **Selective disclosure** — define which transaction fields are visible to each participant.
- **Data minimization** — exclude unnecessary information from individual views.
- **Transparency** — maintain clearly defined and inspectable visibility rules.

## Architecture

Gud Tek separates transaction data from its presentation layer.

A set of configurable visibility rules determines which fields are included in each representation of a transaction. The original data remains unchanged throughout this process.

The current implementation focuses on application-level data visibility. Cryptographic privacy and transaction settlement are outside its scope.
