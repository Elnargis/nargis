#!/usr/bin/env python3
"""Build the V2 resident, business, and control apps with Vite into a new directory."""
import argparse
import os
import subprocess
from pathlib import Path


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path, help='Nargis repository root')
    parser.add_argument('output', type=Path, help='New static output directory')
    args = parser.parse_args()
    source, output = args.source.resolve(), args.output.resolve()
    if not (source / 'package.json').is_file() or not (source / 'vite.config.js').is_file():
        parser.error('source must be a React/Vite Nargis checkout')
    if source == output or output.exists() or source in output.parents or output in source.parents:
        parser.error('output must be a new directory outside the source repository')
    env = os.environ.copy()
    env['NARGIS_DIST_DIR'] = str(output)
    subprocess.run(['npm', 'run', 'build'], cwd=source, env=env, check=True)
    print(f'Prepared three React/Vite role entries in {output}; not deployed.')


if __name__ == '__main__':
    main()
