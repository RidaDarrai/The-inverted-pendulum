( function () {

    "use strict";

    const SVG_NS = "http://www.w3.org/2000/svg";
    const PAD_S = { l: 42, r: 14, t: 28, b: 28 };
    const PAD_T = { l: 48, r: 14, b: 24 };
    const Y_TICKS = 4;
    const SCORE_CAP = 5000;
    const TELE_CAP = 500;
    let fontSize = 12;
    const BEST_C = "#6387A7";
    const MEAN_C = "#8CBCE5";
    const AREA_C = "rgba(140,188,229,0.35)";
    const GRID_C = "rgba(99,135,167,0.15)";
    const AXIS_C = "rgba(99,135,167,0.45)";

    let scoreBox = null;
    let scoreSvg = null;
    let scoreParts = null;
    let scoreData = [];

    let teleBox = null;
    let teleSvg = null;
    let teleParts = null;
    const teleArr = new Array( TELE_CAP );
    let teleHead = 0;
    let teleCount = 0;
    const teleGridLines = [ [], [] ];
    const teleYTexts = [ [], [] ];

    function mk( tag, parent ) {
        const e = document.createElementNS( SVG_NS, tag );
        if( parent ) parent.appendChild( e );
        return e;
    }

    function observe( el, fn ) {
        if( typeof ResizeObserver !== "undefined" ) {
            try {
                const ro = new ResizeObserver( fn );
                ro.observe( el );
            } catch ( e ) {}
        }
        if( typeof window !== "undefined" && window.addEventListener ) window.addEventListener( "resize", fn );
    }

    function niceNum( x, round ) {
        if( !( x > 0 ) ) return 1;
        const exp = Math.floor( Math.log( x ) / Math.LN10 );
        const f = x / Math.pow( 10, exp );
        let nf;
        if( round ) nf = f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10;
        else nf = f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10;
        return nf * Math.pow( 10, exp );
    }

    function tickSet( min, max, n ) {
        if( !isFinite( min ) || !isFinite( max ) ) {
            min = 0;
            max = 1;
        }
        if( min === max ) {
            const pad = Math.abs( min ) * 0.05 + 0.5;
            min -= pad;
            max += pad;
        }
        const step = niceNum( niceNum( max - min, false ) / ( n - 1 ), true );
        const lo = Math.floor( min / step ) * step;
        const hi = Math.ceil( max / step ) * step;
        const vals = [];
        for( let v = lo; v <= hi + step * 1e-9; v += step ) {
            const r = Math.round( v * 1e6 ) / 1e6;
            vals.push( r === 0 ? 0 : r );
        }
        return { lo: lo, hi: hi, step: step, vals: vals };
    }

    function scale( d0, d1, r0, r1 ) {
        const den = d1 - d0 || 1;
        return function ( v ) {
            return r0 + ( r1 - r0 ) * ( v - d0 ) / den;
        };
    }

    function fmtDec( v, step ) {
        let dec = 0;
        if( step > 0 && step < 1 ) dec = Math.min( 3, Math.ceil( -Math.log( step ) / Math.LN10 ) );
        return v.toFixed( dec );
    }

    function pool( arr, n, tag, parent ) {
        while( arr.length < n ) arr.push( mk( tag, parent ) );
        while( arr.length > n ) parent.removeChild( arr.pop() );
        return arr;
    }

    function linePath( pts, sx, sy ) {
        let d = "";
        for( let i = 0; i < pts.length; i++ ) {
            d += ( i ? "L" : "M" ) + sx( pts[ i ].x ).toFixed( 2 ) + " " + sy( pts[ i ].y ).toFixed( 2 );
        }
        return d;
    }

    function areaPath( pts, sx, sy, baseY ) {
        if( !pts.length ) return "";
        let d = "M" + sx( pts[ 0 ].x ).toFixed( 2 ) + " " + baseY.toFixed( 2 );
        for( let i = 0; i < pts.length; i++ ) {
            d += "L" + sx( pts[ i ].x ).toFixed( 2 ) + " " + sy( pts[ i ].y ).toFixed( 2 );
        }
        d += "L" + sx( pts[ pts.length - 1 ].x ).toFixed( 2 ) + " " + baseY.toFixed( 2 ) + "Z";
        return d;
    }

    function measure( box, svg, dw, dh ) {
        const w = Math.round( box.clientWidth ) || dw;
        const h = Math.round( box.clientHeight ) || dh;
        fontSize = Math.max( 10, Math.min( 13, w / 34 ) );
        svg.setAttribute( "viewBox", "0 0 " + w + " " + h );
        return { w: w, h: h };
    }

    function setLine( el, x1, y1, x2, y2, stroke, width ) {
        el.setAttribute( "x1", x1.toFixed( 2 ) );
        el.setAttribute( "y1", y1.toFixed( 2 ) );
        el.setAttribute( "x2", x2.toFixed( 2 ) );
        el.setAttribute( "y2", y2.toFixed( 2 ) );
        el.setAttribute( "stroke", stroke );
        el.setAttribute( "stroke-width", String( width ) );
    }

    function setText( el, x, y, text, anchor ) {
        el.setAttribute( "x", x.toFixed( 2 ) );
        el.setAttribute( "y", y.toFixed( 2 ) );
        el.setAttribute( "font-size", String( fontSize ) );
        el.setAttribute( "text-anchor", anchor );
        el.setAttribute( "fill", BEST_C );
        el.textContent = text;
    }

    function renderScore() {
        if( !scoreParts || !scoreBox ) return;
        const m = measure( scoreBox, scoreSvg, 600, 220 );
        const P = PAD_S;
        const parts = scoreParts;
        const data = scoreData;
        const baseY = m.h - P.b;
        setLine( parts.axisLine, P.l, baseY, m.w - P.r, baseY, AXIS_C, 1 );
        parts.readout.setAttribute( "x", String( m.w - P.r ) );
        parts.readout.setAttribute( "y", String( fontSize + 2 ) );
        if( !data.length ) {
            parts.area.setAttribute( "d", "" );
            parts.meanP.setAttribute( "d", "" );
            parts.bestP.setAttribute( "d", "" );
            parts.readout.textContent = "";
            pool( parts.yLines, 0, "line", parts.gridG );
            pool( parts.yTexts, 0, "text", parts.labelsG );
            pool( parts.xTexts, 0, "text", parts.labelsG );
            return;
        }
        let xmin = data[ 0 ].x;
        let xmax = data[ 0 ].x;
        let ymin = Infinity;
        let ymax = -Infinity;
        for( let i = 0; i < data.length; i++ ) {
            const d = data[ i ];
            if( d.x < xmin ) xmin = d.x;
            if( d.x > xmax ) xmax = d.x;
            if( d.mean < ymin ) ymin = d.mean;
            if( d.best < ymin ) ymin = d.best;
            if( d.mean > ymax ) ymax = d.mean;
            if( d.best > ymax ) ymax = d.best;
        }
        if( xmin === xmax ) {
            xmin -= 1;
            xmax += 1;
        }
        const ty = tickSet( ymin, ymax, m.w < 400 ? 3 : Y_TICKS );
        const sx = scale( xmin, xmax, P.l, m.w - P.r );
        const sy = scale( ty.lo, ty.hi, baseY, P.t );
        const yLines = pool( parts.yLines, ty.vals.length, "line", parts.gridG );
        const yTexts = pool( parts.yTexts, ty.vals.length, "text", parts.labelsG );
        for( let i = 0; i < ty.vals.length; i++ ) {
            const y = sy( ty.vals[ i ] );
            setLine( yLines[ i ], P.l, y, m.w - P.r, y, GRID_C, 1 );
            setText( yTexts[ i ], P.l - 8, y + 5.5, fmtDec( ty.vals[ i ], ty.step ), "end" );
        }
        const tickCount = m.w < 400 ? 3 : 6;
        const xStep = Math.max( 1, Math.ceil( ( xmax - xmin ) / ( tickCount - 1 ) ) );
        const xValues = [];
        for( let x = Math.ceil( xmin ); x <= xmax; x += xStep ) xValues.push( x );
        if( xValues[ xValues.length - 1 ] !== xmax ) xValues.push( xmax );
        const xTexts = pool( parts.xTexts, xValues.length, "text", parts.labelsG );
        for( let i = 0; i < xValues.length; i++ ) {
            const xv = xValues[ i ];
            const anchor = i === 0 ? "start" : i === xValues.length - 1 ? "end" : "middle";
            setText( xTexts[ i ], sx( xv ), baseY + fontSize + 4, String( xv ), anchor );
        }
        const meanPts = [];
        const bestPts = [];
        for( let i = 0; i < data.length; i++ ) {
            meanPts.push( { x: data[ i ].x, y: data[ i ].mean } );
            bestPts.push( { x: data[ i ].x, y: data[ i ].best } );
        }
        parts.area.setAttribute( "d", areaPath( meanPts, sx, sy, baseY ) );
        parts.meanP.setAttribute( "d", linePath( meanPts, sx, sy ) );
        parts.bestP.setAttribute( "d", linePath( bestPts, sx, sy ) );
        parts.readout.textContent = "best " + data[ data.length - 1 ].best.toFixed( 1 );
    }

    function initScore() {
        if( typeof document === "undefined" || scoreParts ) return;
        scoreBox = document.getElementById( "score-container" );
        if( !scoreBox ) return;
        scoreSvg = mk( "svg", scoreBox );
        scoreSvg.style.width = "100%";
        scoreSvg.style.height = "100%";
        scoreSvg.style.display = "block";
        const parts = {
            gridG: mk( "g", scoreSvg ),
            area: mk( "path", scoreSvg ),
            meanP: mk( "path", scoreSvg ),
            bestP: mk( "path", scoreSvg ),
            labelsG: mk( "g", scoreSvg ),
            readout: mk( "text", scoreSvg ),
            yLines: [],
            yTexts: [],
            xTexts: []
        };
        parts.area.setAttribute( "fill", AREA_C );
        parts.area.setAttribute( "stroke", "none" );
        parts.meanP.setAttribute( "fill", "none" );
        parts.meanP.setAttribute( "stroke", MEAN_C );
        parts.meanP.setAttribute( "stroke-width", "2" );
        parts.meanP.setAttribute( "stroke-linejoin", "round" );
        parts.bestP.setAttribute( "fill", "none" );
        parts.bestP.setAttribute( "stroke", BEST_C );
        parts.bestP.setAttribute( "stroke-width", "2" );
        parts.bestP.setAttribute( "stroke-linejoin", "round" );
        parts.readout.setAttribute( "text-anchor", "end" );
        parts.readout.setAttribute( "font-size", String( fontSize ) );
        parts.readout.setAttribute( "font-weight", "700" );
        parts.readout.setAttribute( "fill", BEST_C );
        parts.axisLine = mk( "line", scoreSvg );
        scoreParts = parts;
        observe( scoreBox, renderScore );
        renderScore();
    }

    function renderTelemetry() {
        if( !teleParts || !teleBox ) return;
        const m = measure( teleBox, teleSvg, 600, 220 );
        const P = PAD_T;
        const parts = teleParts;
        if( !teleCount ) {
            parts.speedP.setAttribute( "d", "" );
            parts.thetaP.setAttribute( "d", "" );
            for( let i = 0; i < 2; i++ ) {
                pool( teleGridLines[ i ], 0, "line", parts.gridG );
                pool( teleYTexts[ i ], 0, "text", parts.labelsG );
            }
            pool( parts.xTexts, 0, "text", parts.labelsG );
            return;
        }
        const pts = [];
        for( let i = 0; i < teleCount; i++ ) pts.push( teleArr[ ( teleHead + i ) % TELE_CAP ] );
        let xmin = pts[ 0 ].t;
        let xmax = pts[ pts.length - 1 ].t;
        if( xmin === xmax ) {
            xmin -= 0.5;
            xmax += 0.5;
        }
        const sx = scale( xmin, xmax, P.l, m.w - P.r );
        const top = 7;
        const gap = 15;
        const labelBand = fontSize + 4;
        const bottom = fontSize + 9;
        const plotH = Math.max( 26, ( m.h - top - bottom - gap - 2 * labelBand ) / 2 );
        const series = [
            { key: "speed", label: "Step rate (steps/s)", path: parts.speedP, color: BEST_C, minSpan: 2 },
            { key: "theta", label: "Pole angle (rad)", path: parts.thetaP, color: MEAN_C, minSpan: 0.1 }
        ];

        for( let s = 0; s < series.length; s++ ) {
            const item = series[ s ];
            let ymin = Infinity;
            let ymax = -Infinity;
            const values = [];
            for( let i = 0; i < pts.length; i++ ) {
                const value = pts[ i ][ item.key ];
                values.push( value );
                if( value < ymin ) ymin = value;
                if( value > ymax ) ymax = value;
            }
            const mid = ( ymin + ymax ) / 2;
            const halfSpan = Math.max( ( ymax - ymin ) * 0.58, item.minSpan / 2 );
            const ty = tickSet( mid - halfSpan, mid + halfSpan, 3 );
            const rowTop = top + s * ( labelBand + plotH + gap );
            const plotTop = rowTop + labelBand;
            const plotBottom = plotTop + plotH;
            const sy = scale( ty.lo, ty.hi, plotBottom, plotTop );
            const grid = pool( teleGridLines[ s ], ty.vals.length, "line", parts.gridG );
            const labels = pool( teleYTexts[ s ], ty.vals.length, "text", parts.labelsG );
            setText( parts.seriesLabels[ s ], P.l, rowTop + fontSize, item.label, "start" );
            parts.seriesLabels[ s ].setAttribute( "font-weight", "700" );
            parts.seriesLabels[ s ].setAttribute( "fill", item.color );
            setLine( parts.axisLines[ s ], P.l, plotBottom, m.w - P.r, plotBottom, AXIS_C, 1 );

            for( let i = 0; i < ty.vals.length; i++ ) {
                const y = sy( ty.vals[ i ] );
                setLine( grid[ i ], P.l, y, m.w - P.r, y, GRID_C, 1 );
                setText( labels[ i ], P.l - 6, y + fontSize * 0.35, fmtDec( ty.vals[ i ], ty.step ), "end" );
            }

            const linePts = [];
            for( let i = 0; i < pts.length; i++ ) {
                linePts.push( { x: pts[ i ].t, y: values[ i ] } );
            }
            item.path.setAttribute( "d", linePath( linePts, sx, sy ) );
        }

        const xTicks = m.w < 400 ? 3 : 5;
        const xStep = ( xmax - xmin ) / ( xTicks - 1 );
        const xTexts = pool( parts.xTexts, xTicks, "text", parts.labelsG );
        const bottomY = m.h - 3;
        for( let i = 0; i < xTicks; i++ ) {
            const xv = xmin + i * xStep;
            const anchor = i === 0 ? "start" : i === xTicks - 1 ? "end" : "middle";
            setText( xTexts[ i ], sx( xv ), bottomY, fmtDec( xv, xStep ), anchor );
        }
    }

    function initTelemetry() {
        if( typeof document === "undefined" || teleParts ) return;
        teleBox = document.getElementById( "telemetry-container" );
        if( !teleBox ) return;
        teleSvg = mk( "svg", teleBox );
        teleSvg.style.width = "100%";
        teleSvg.style.height = "100%";
        teleSvg.style.display = "block";
        const parts = {
            gridG: mk( "g", teleSvg ),
            speedP: mk( "path", teleSvg ),
            thetaP: mk( "path", teleSvg ),
            labelsG: mk( "g", teleSvg ),
            axisLines: [ mk( "line", teleSvg ), mk( "line", teleSvg ) ],
            seriesLabels: [ mk( "text", teleSvg ), mk( "text", teleSvg ) ],
            xTexts: []
        };
        parts.speedP.setAttribute( "fill", "none" );
        parts.speedP.setAttribute( "stroke", BEST_C );
        parts.speedP.setAttribute( "stroke-width", "2" );
        parts.speedP.setAttribute( "stroke-linejoin", "round" );
        parts.thetaP.setAttribute( "fill", "none" );
        parts.thetaP.setAttribute( "stroke", MEAN_C );
        parts.thetaP.setAttribute( "stroke-width", "2" );
        parts.thetaP.setAttribute( "stroke-linejoin", "round" );
        for( let i = 0; i < parts.axisLines.length; i++ ) {
            parts.axisLines[ i ].setAttribute( "stroke", AXIS_C );
            parts.axisLines[ i ].setAttribute( "stroke-width", "1" );
        }
        teleParts = parts;
        observe( teleBox, renderTelemetry );
        renderTelemetry();
    }

    function setTrainingData( generations ) {
        if( !scoreParts ) initScore();
        if( !scoreParts ) return;
        scoreData = [];
        if( Array.isArray( generations ) ) {
            generations.forEach( function ( generation ) {
                const x = Number( generation && generation.gen );
                const best = Number( generation && generation.best );
                const mean = Number( generation && generation.mean );
                if( Number.isFinite( x ) && Number.isFinite( best ) && Number.isFinite( mean ) ) {
                    scoreData.push( { x, best, mean } );
                }
            } );
        }
        if( scoreData.length > SCORE_CAP ) scoreData = scoreData.slice( -SCORE_CAP );
        renderScore();
    }

    function pushTelemetry( point ) {
        if( !point || !isFinite( point.t ) || !isFinite( point.speed ) || !isFinite( point.theta ) ) return;
        if( !teleParts ) initTelemetry();
        if( !teleParts ) return;
        const p = { t: +point.t, speed: +point.speed, theta: +point.theta };
        if( teleCount < TELE_CAP ) {
            teleArr[ ( teleHead + teleCount ) % TELE_CAP ] = p;
            teleCount++;
        } else {
            teleArr[ teleHead ] = p;
            teleHead = ( teleHead + 1 ) % TELE_CAP;
        }
        renderTelemetry();
    }

    function reset() {
        teleHead = 0;
        teleCount = 0;
        if( teleParts ) renderTelemetry();
    }

    const charts = { initScore, initTelemetry, setTrainingData, pushTelemetry, reset };

    if( typeof window !== "undefined" ) ( window.RL ||= {} ).charts = charts;
    if( typeof module !== "undefined" ) module.exports = { charts };

})();
