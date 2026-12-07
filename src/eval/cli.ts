#!/usr/bin/env node
/**
 * Command-line entry point: runs both suites against every reference profile and prints the
 * results. Flags: `--details` lists failing cases, `--json` prints the full report as JSON.
 *
 * @module
 */

import { formatReport, runEvaluation } from './harness.js';
import { REFERENCE_PROFILES, createReferenceSystem } from './reference-system.js';

const args = new Set(process.argv.slice(2));
const report = await runEvaluation({
  systems: REFERENCE_PROFILES.map((profile) => createReferenceSystem(profile.layers, { name: profile.name })),
});

if (args.has('--json')) {
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log(formatReport(report, { details: args.has('--details') }));
}
