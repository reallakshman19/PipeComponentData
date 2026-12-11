import { MM_PER_FT, MM_PER_IN } from '../../../src/engine/units.js';

export function loopDrawing(LoopCanvas) {
  return class extends LoopCanvas {
    drawScene() {
      if (this.dims) super.drawScene();
      else this.drawText('Enter valid loop inputs to preview the route', this.canvas.width / 2, this.canvas.height / 2);
    }

    drawDim(x1, y1, x2, y2, text, id, offset, color) {
      const name = /^([SGWH]):/.exec(text)?.[1];
      const feet = this.dims?.[name?.toLowerCase()];
      if (Number.isFinite(feet)) {
        const value = this.metricUnits ? feet * MM_PER_FT / 1000 : feet;
        text = `${Number(value.toPrecision(8))} ${this.metricUnits ? 'm' : 'ft'} · ${name}`;
      }
      super.drawDim(x1, y1, x2, y2, text, this.allowDimensionEdit ? id : null, offset, color);
    }

    drawText(text, ...style) {
      if (this.metricUnits) text = text.replace(/(-?\d+(?:\.\d+)?) °F$/, (_, value) => `${Math.round((Number(value) - 32) * 5 / 9)} °C`);
      super.drawText(text, ...style);
    }
  };
}

export function rackSectionDrawing(RackSectionCanvas) {
  return class extends RackSectionCanvas {
    drawScene() {
      const { width, height } = this.canvas;
      if (!(this.physicalWidthMm > 0)) {
        this.drawText('Section preview unavailable for current inputs', width / 2, height / 2);
        return;
      }
      const maxDiameter = Math.max(...this.pipes.map(pipe => pipe.envelopeMm));
      const scale = Math.max(0, Math.min((width - 38) / this.physicalWidthMm, (height - 74) / maxDiameter, 2));
      const span = this.physicalWidthMm * scale;
      const left = (width - span) / 2;
      const baseline = height - 38;
      this.ctx.fillStyle = this.colors.grid;
      this.ctx.fillRect(left, baseline, span, 7);
      for (const pipe of this.pipes) {
        const x = left + pipe.centerMm * scale;
        const radius = pipe.od_in * MM_PER_IN / 2 * scale;
        const insulatedRadius = pipe.envelopeMm / 2 * scale;
        const y = baseline - insulatedRadius;
        if (insulatedRadius > radius) this.drawCircle(x, y, insulatedRadius, this.colors.grid, false);
        this.drawCircle(x, y, radius, this.colors.pipe, false);
        this.drawText(`L${pipe.lineNo}`, x, y - insulatedRadius - 12);
      }
      const value = this.metricUnits ? this.physicalWidthMm : this.physicalWidthMm / MM_PER_IN;
      this.drawText(`Envelope ${value.toFixed(1)} ${this.metricUnits ? 'mm' : 'in'}`, width / 2, baseline + 24);
    }
  };
}

export function rackPlanDrawing(RackPlanCanvas) {
  return class extends RackPlanCanvas {
    drawText(text, ...style) {
      super.drawText(typeof text === 'string' && text.startsWith('Physical routes •') ? 'Plan from straight-section offsets' : text, ...style);
    }
  };
}
