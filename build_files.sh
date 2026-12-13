#!/usr/bin/env bash
set -o errexit

mkdir -p staticfiles_build/static
cp -R static/* staticfiles_build/static/
