'use strict';

const fs = require('fs');

const VIRTUAL_PREFIXES = ['lo', 'docker', 'br-', 'veth', 'virbr'];

function isVirtualInterface(name) {
  return VIRTUAL_PREFIXES.some((prefix) => name === prefix || name.startsWith(prefix));
}

function parseProcNetDev(raw) {
  const lines = String(raw || '').split('\n');
  let physicalRx = 0;
  let physicalTx = 0;
  const physicalIfaces = [];

  let fallbackRx = 0;
  let fallbackTx = 0;
  const fallbackIfaces = [];

  for (let i = 2; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (!line) continue;
    const colonIdx = line.indexOf(':');
    if (colonIdx <= 0) continue;

    const iface = line.slice(0, colonIdx).trim();
    if (!iface || iface === 'lo') continue;

    const cols = line.slice(colonIdx + 1).trim().split(/\s+/);
    if (cols.length < 9) continue;

    const rx = Number.parseInt(cols[0], 10);
    const tx = Number.parseInt(cols[8], 10);
    if (!Number.isFinite(rx) || !Number.isFinite(tx)) continue;

    fallbackRx += rx;
    fallbackTx += tx;
    fallbackIfaces.push(iface);

    if (!isVirtualInterface(iface)) {
      physicalRx += rx;
      physicalTx += tx;
      if (rx > 0 || tx > 0) {
        physicalIfaces.push(iface);
      }
    }
  }

  if (physicalIfaces.length > 0 || physicalRx > 0 || physicalTx > 0) {
    return {
      rxBytes: physicalRx,
      txBytes: physicalTx,
      interfaces: physicalIfaces,
    };
  }

  return {
    rxBytes: fallbackRx,
    txBytes: fallbackTx,
    interfaces: fallbackIfaces,
  };
}

class NetSpeedMonitor {
  constructor(procPath = '/proc/net/dev') {
    this.procPath = procPath;
    this.prevSample = null;
  }

  sample() {
    let raw;
    try {
      raw = fs.readFileSync(this.procPath, 'utf8');
    } catch {
      return { rxBps: 0, txBps: 0, interfaces: [], available: false };
    }

    const now = Date.now();
    const current = parseProcNetDev(raw);

    if (!this.prevSample) {
      this.prevSample = { ...current, ts: now };
      return {
        rxBps: 0,
        txBps: 0,
        interfaces: current.interfaces,
        available: true,
      };
    }

    const elapsedSec = (now - this.prevSample.ts) / 1000;
    if (elapsedSec < 0.25) {
      return {
        rxBps: this.lastRxBps || 0,
        txBps: this.lastTxBps || 0,
        interfaces: current.interfaces,
        available: true,
      };
    }

    const rxDelta = current.rxBytes - this.prevSample.rxBytes;
    const txDelta = current.txBytes - this.prevSample.txBytes;
    const rxBps = rxDelta >= 0 ? Math.round(rxDelta / elapsedSec) : 0;
    const txBps = txDelta >= 0 ? Math.round(txDelta / elapsedSec) : 0;

    this.prevSample = { ...current, ts: now };
    this.lastRxBps = rxBps;
    this.lastTxBps = txBps;

    return {
      rxBps,
      txBps,
      interfaces: current.interfaces,
      available: true,
    };
  }
}

module.exports = {
  isVirtualInterface,
  parseProcNetDev,
  NetSpeedMonitor,
};

