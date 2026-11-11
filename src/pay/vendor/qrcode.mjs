import { createRequire } from 'module';

const require = createRequire(import.meta.url);

//---------------------------------------------------------------------
//
// QR Code Generator for JavaScript
//
// Copyright (c) 2009 Kazuhiko Arase
//
// URL: http://www.d-project.com/
//
// Licensed under the MIT license:
//  http://www.opensource.org/licenses/mit-license.php
//
// The word 'QR Code' is registered trademark of
// DENSO WAVE INCORPORATED
//  http://www.denso-wave.com/qrcode/faqpatent-e.html
//
//---------------------------------------------------------------------

//---------------------------------------------------------------------
// qrcode
//---------------------------------------------------------------------

/**
 * qrcode
 * @param typeNumber 1 to 40
 * @param errorCorrectionLevel 'L','M','Q','H'
 */
export const qrcode = function(typeNumber, errorCorrectionLevel) {

  const PAD0 = 0xEC;
  const PAD1 = 0x11;

  let _typeNumber = typeNumber;
  const _errorCorrectionLevel = QRErrorCorrectionLevel[errorCorrectionLevel];
  let _modules = null;
  let _moduleCount = 0;
  let _dataCache = null;
  const _dataList = [];

  const _this = {};

  const makeImpl = function(test, maskPattern) {

    _moduleCount = _typeNumber * 4 + 17;
    _modules = function(moduleCount) {
      const modules = new Array(moduleCount);
      for (let row = 0; row < moduleCount; row += 1) {
        modules[row] = new Array(moduleCount);
        for (let col = 0; col < moduleCount; col += 1) {
          modules[row][col] = null;
        }
      }
      return modules;
    }(_moduleCount);

    setupPositionProbePattern(0, 0);
    setupPositionProbePattern(_moduleCount - 7, 0);
    setupPositionProbePattern(0, _moduleCount - 7);
    setupPositionAdjustPattern();
    setupTimingPattern();
    setupTypeInfo(test, maskPattern);

    if (_typeNumber >= 7) {
      setupTypeNumber(test);
    }

    if (_dataCache == null) {
      _dataCache = createData(_typeNumber, _errorCorrectionLevel, _dataList);
    }

    mapData(_dataCache, maskPattern);
  };

  const setupPositionProbePattern = function(row, col) {

    for (let r = -1; r <= 7; r += 1) {

      if (row + r <= -1 || _moduleCount <= row + r) continue;

      for (let c = -1; c <= 7; c += 1) {

        if (col + c <= -1 || _moduleCount <= col + c) continue;

        if ( (0 <= r && r <= 6 && (c == 0 || c == 6) )
            || (0 <= c && c <= 6 && (r == 0 || r == 6) )
            || (2 <= r && r <= 4 && 2 <= c && c <= 4) ) {
          _modules[row + r][col + c] = true;
        } else {
          _modules[row + r][col + c] = false;
        }
      }
    }
  };

  const getBestMaskPattern = function() {

    let minLostPoint = 0;
    let pattern = 0;

    for (let i = 0; i < 8; i += 1) {

      makeImpl(true, i);

      const lostPoint = QRUtil.getLostPoint(_this);

      if (i == 0 || minLostPoint > lostPoint) {
        minLostPoint = lostPoint;
        pattern = i;
      }
    }

    return pattern;
  };

  const setupTimingPattern = function() {

    for (let r = 8; r < _moduleCount - 8; r += 1) {
      if (_modules[r][6] != null) {
        continue;
      }
      _modules[r][6] = (r % 2 == 0);
    }

    for (let c = 8; c < _moduleCount - 8; c += 1) {
      if (_modules[6][c] != null) {
        continue;
      }
      _modules[6][c] = (c % 2 == 0);
    }
  };

  const setupPositionAdjustPattern = function() {

    const pos = QRUtil.getPatternPosition(_typeNumber);

    for (let i = 0; i < pos.length; i += 1) {

      for (let j = 0; j < pos.length; j += 1) {

        const row = pos[i];
        const col = pos[j];

        if (_modules[row][col] != null) {
          continue;
        }

        for (let r = -2; r <= 2; r += 1) {

          for (let c = -2; c <= 2; c += 1) {

            if (r == -2 || r == 2 || c == -2 || c == 2
                || (r == 0 && c == 0) ) {
              _modules[row + r][col + c] = true;
            } else {
              _modules[row + r][col + c] = false;
            }
          }
        }
      }
    }
  };

  const setupTypeNumber = function(test) {

    const bits = QRUtil.getBCHTypeNumber(_typeNumber);

    for (let i = 0; i < 18; i += 1) {
      const mod = (!test && ( (bits >> i) & 1) == 1);
      _modules[Math.floor(i / 3)][i % 3 + _moduleCount - 8 - 3] = mod;
    }

    for (let i = 0; i < 18; i += 1) {
      const mod = (!test && ( (bits >> i) & 1) == 1);
      _modules[i % 3 + _moduleCount - 8 - 3][Math.floor(i / 3)] = mod;
    }
  };

  const setupTypeInfo = function(test, maskPattern) {

    const data = (_errorCorrectionLevel << 3) | maskPattern;
    const bits = QRUtil.getBCHTypeInfo(data);

    // vertical
    for (let i = 0; i < 15; i += 1) {

      const mod = (!test && ( (bits >> i) & 1) == 1);

      if (i < 6) {
        _modules[i][8] = mod;
      } else if (i < 8) {
        _modules[i + 1][8] = mod;
      } else {
        _modules[_moduleCount - 15 + i][8] = mod;
      }
    }

    // horizontal
    for (let i = 0; i < 15; i += 1) {

      const mod = (!test && ( (bits >> i) & 1) == 1);

      if (i < 8) {
        _modules[8][_moduleCount - i - 1] = mod;
      } else if (i < 9) {
        _modules[8][15 - i - 1 + 1] = mod;
      } else {
        _modules[8][15 - i - 1] = mod;
      }
    }

    // fixed module
    _modules[_moduleCount - 8][8] = (!test);
  };

  const mapData = function(data, maskPattern) {

    let inc = -1;
    let row = _moduleCount - 1;
    let bitIndex = 7;
    let byteIndex = 0;
    const maskFunc = QRUtil.getMaskFunction(maskPattern);

    for (let col = _moduleCount - 1; col > 0; col -= 2) {

      if (col == 6) col -= 1;

      while (true) {

        for (let c = 0; c < 2; c += 1) {

          if (_modules[row][col - c] == null) {

            let dark = false;

            if (byteIndex < data.length) {
              dark = ( ( (data[byteIndex] >>> bitIndex) & 1) == 1);
            }

            const mask = maskFunc(row, col - c);

            if (mask) {
              dark = !dark;
            }

            _modules[row][col - c] = dark;
            bitIndex -= 1;

            if (bitIndex == -1) {
              byteIndex += 1;
              bitIndex = 7;
            }
          }
        }

        row += inc;

        if (row < 0 || _moduleCount <= row) {
          row -= inc;
          inc = -inc;
          break;
        }
      }
    }
  };

  const createBytes = function(buffer, rsBlocks) {

    let offset = 0;

    let maxDcCount = 0;
    let maxEcCount = 0;

    const dcdata = new Array(rsBlocks.length);
    const ecdata = new Array(rsBlocks.length);

    for (let r = 0; r < rsBlocks.length; r += 1) {

      const dcCount = rsBlocks[r].dataCount;
      const ecCount = rsBlocks[r].totalCount - dcCount;

      maxDcCount = Math.max(maxDcCount, dcCount);
      maxEcCount = Math.max(maxEcCount, ecCount);

      dcdata[r] = new Array(dcCount);

      for (let i = 0; i < dcdata[r].length; i += 1) {
        dcdata[r][i] = 0xff & buffer.getBuffer()[i + offset];
      }
      offset += dcCount;

      const rsPoly = QRUtil.getErrorCorrectPolynomial(ecCount);
      const rawPoly = qrPolynomial(dcdata[r], rsPoly.getLength() - 1);

      const modPoly = rawPoly.mod(rsPoly);
      ecdata[r] = new Array(rsPoly.getLength() - 1);
      for (let i = 0; i < ecdata[r].length; i += 1) {
        const modIndex = i + modPoly.getLength() - ecdata[r].length;
        ecdata[r][i] = (modIndex >= 0)? modPoly.getAt(modIndex) : 0;
      }
    }

    let totalCodeCount = 0;
    for (let i = 0; i < rsBlocks.length; i += 1) {
      totalCodeCount += rsBlocks[i].totalCount;
    }

    const data = new Array(totalCodeCount);
    let index = 0;

    for (let i = 0; i < maxDcCount; i += 1) {
      for (let r = 0; r < rsBlocks.length; r += 1) {
        if (i < dcdata[r].length) {
          data[index] = dcdata[r][i];
          index += 1;
        }
      }
    }

    for (let i = 0; i < maxEcCount; i += 1) {
      for (let r = 0; r < rsBlocks.length; r += 1) {
        if (i < ecdata[r].length) {
          data[index] = ecdata[r][i];
          index += 1;
        }
      }
    }

    return data;
  };

  const createData = function(typeNumber, errorCorrectionLevel, dataList) {

    const rsBlocks = QRRSBlock.getRSBlocks(typeNumber, errorCorrectionLevel);

    const buffer = qrBitBuffer();

    for (let i = 0; i < dataList.length; i += 1) {
      const data = dataList[i];
      buffer.put(data.getMode(), 4);
      buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber) );
      data.write(buffer);
    }

    // calc num max data.
    let totalDataCount = 0;
    for (let i = 0; i < rsBlocks.length; i += 1) {
      totalDataCount += rsBlocks[i].dataCount;
    }

    if (buffer.getLengthInBits() > totalDataCount * 8) {
      throw 'code length overflow. ('
        + buffer.getLengthInBits()
        + '>'
        + totalDataCount * 8
        + ')';
    }

    // end code
    if (buffer.getLengthInBits() + 4 <= totalDataCount * 8) {
      buffer.put(0, 4);
    }

    // padding
    while (buffer.getLengthInBits() % 8 != 0) {
      buffer.putBit(false);
    }

    // padding
    while (true) {

      if (buffer.getLengthInBits() >= totalDataCount * 8) {
        break;
      }
      buffer.put(PAD0, 8);

      if (buffer.getLengthInBits() >= totalDataCount * 8) {
        break;
      }
      buffer.put(PAD1, 8);
    }

    return createBytes(buffer, rsBlocks);
  };

  _this.addData = function(data, mode) {

    mode = mode || 'Byte';

    let newData = null;

    switch(mode) {
    case 'Numeric' :
      newData = qrNumber(data);
      break;
    case 'Alphanumeric' :
      newData = qrAlphaNum(data);
      break;
    case 'Byte' :
      newData = qr8BitByte(data);
      break;
    case 'Kanji' :
      newData = qrKanji(data);
      break;
    default :
      throw 'mode:' + mode;
    }

    _dataList.push(newData);
    _dataCache = null;
  };

  _this.isDark = function(row, col) {
    if (row < 0 || _moduleCount <= row || col < 0 || _moduleCount <= col) {
      throw row + ',' + col;
    }
    return _modules[row][col];
  };

  _this.getModuleCount = function() {
    return _moduleCount;
  };

  _this.make = function() {
    if (_typeNumber < 1) {
      let typeNumber = 1;

      for (; typeNumber < 40; typeNumber++) {
        const rsBlocks = QRRSBlock.getRSBlocks(typeNumber, _errorCorrectionLevel);
        const buffer = qrBitBuffer();

        for (let i = 0; i < _dataList.length; i++) {
          const data = _dataList[i];
          buffer.put(data.getMode(), 4);
          buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber) );
          data.write(buffer);
        }

        let totalDataCount = 0;
        for (let i = 0; i < rsBlocks.length; i++) {
          totalDataCount += rsBlocks[i].dataCount;
        }

        if (buffer.getLengthInBits() <= totalDataCount * 8) {
          break;
        }
      }

      _typeNumber = typeNumber;
    }

    makeImpl(false, getBestMaskPattern() );
  };

  _this.createTableTag = function(cellSize, margin) {

    cellSize = cellSize || 2;
    margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

    let qrHtml = '';

    qrHtml += '<table style="';
    qrHtml += ' border-width: 0px; border-style: none;';
    qrHtml += ' border-collapse: collapse;';
    qrHtml += ' padding: 0px; margin: ' + margin + 'px;';
    qrHtml += '">';
    qrHtml += '<tbody>';

    for (let r = 0; r < _this.getModuleCount(); r += 1) {

      qrHtml += '<tr>';

      for (let c = 0; c < _this.getModuleCount(); c += 1) {
        qrHtml += '<td style="';
        qrHtml += ' border-width: 0px; border-style: none;';
        qrHtml += ' border-collapse: collapse;';
        qrHtml += ' padding: 0px; margin: 0px;';
        qrHtml += ' width: ' + cellSize + 'px;';
        qrHtml += ' height: ' + cellSize + 'px;';
        qrHtml += ' background-color: ';
        qrHtml += _this.isDark(r, c)? '#000000' : '#ffffff';
        qrHtml += ';';
        qrHtml += '"/>';
      }

      qrHtml += '</tr>';
    }

    qrHtml += '</tbody>';
    qrHtml += '</table>';

    return qrHtml;
  };

  _this.createSvgTag = function(cellSize, margin, alt, title) {

    let opts = {};
    if (typeof arguments[0] == 'object') {
      // Called by options.
      opts = arguments[0];
      // overwrite cellSize and margin.
      cellSize = opts.cellSize;
      margin = opts.margin;
      alt = opts.alt;
      title = opts.title;
    }

    cellSize = cellSize || 2;
    margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

    // Compose alt property surrogate
    alt = (typeof alt === 'string') ? {text: alt} : alt || {};
    alt.text = alt.text || null;
    alt.id = (alt.text) ? alt.id || 'qrcode-description' : null;

    // Compose title property surrogate
    title = (typeof title === 'string') ? {text: title} : title || {};
    title.text = title.text || null;
    title.id = (title.text) ? title.id || 'qrcode-title' : null;

    const size = _this.getModuleCount() * cellSize + margin * 2;
    let c, mc, r, mr, qrSvg='', rect;

    rect = 'l' + cellSize + ',0 0,' + cellSize +
      ' -' + cellSize + ',0 0,-' + cellSize + 'z ';

    qrSvg += '<svg version="1.1" xmlns="http://www.w3.org/2000/svg"';
    qrSvg += !opts.scalable ? ' width="' + size + 'px" height="' + size + 'px"' : '';
    qrSvg += ' viewBox="0 0 ' + size + ' ' + size + '" ';
    qrSvg += ' preserveAspectRatio="xMinYMin meet"';
    qrSvg += (title.text || alt.text) ? ' role="img" aria-labelledby="' +
        escapeXml([title.id, alt.id].join(' ').trim() ) + '"' : '';
    qrSvg += '>';
    qrSvg += (title.text) ? '<title id="' + escapeXml(title.id) + '">' +
        escapeXml(title.text) + '</title>' : '';
    qrSvg += (alt.text) ? '<description id="' + escapeXml(alt.id) + '">' +
        escapeXml(alt.text) + '</description>' : '';
    qrSvg += '<rect width="100%" height="100%" fill="white" cx="0" cy="0"/>';
    qrSvg += '<path d="';

    for (r = 0; r < _this.getModuleCount(); r += 1) {
      mr = r * cellSize + margin;
      for (c = 0; c < _this.getModuleCount(); c += 1) {
        if (_this.isDark(r, c) ) {
          mc = c*cellSize+margin;
          qrSvg += 'M' + mc + ',' + mr + rect;
        }
      }
    }

    qrSvg += '" stroke="transparent" fill="black"/>';
    qrSvg += '</svg>';

    return qrSvg;
  };

  _this.createDataURL = function(cellSize, margin) {

    cellSize = cellSize || 2;
    margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

    const size = _this.getModuleCount() * cellSize + margin * 2;
    const min = margin;
    const max = size - margin;

    return createDataURL(size, size, function(x, y) {
      if (min <= x && x < max && min <= y && y < max) {
        const c = Math.floor( (x - min) / cellSize);
        const r = Math.floor( (y - min) / cellSize);
        return _this.isDark(r, c)? 0 : 1;
      } else {
        return 1;
      }
    } );
  };

  _this.createImgTag = function(cellSize, margin, alt) {

    cellSize = cellSize || 2;
    margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

    const size = _this.getModuleCount() * cellSize + margin * 2;

    let img = '';
    img += '<img';
    img += '\u0020src="';
    img += _this.createDataURL(cellSize, margin);
    img += '"';
    img += '\u0020width="';
    img += size;
    img += '"';
    img += '\u0020height="';
    img += size;
    img += '"';
    if (alt) {
      img += '\u0020alt="';
      img += escapeXml(alt);
      img += '"';
    }
    img += '/>';

    return img;
  };

  const escapeXml = function(s) {
    let escaped = '';
    for (let i = 0; i < s.length; i += 1) {
      const c = s.charAt(i);
      switch(c) {
      case '<': escaped += '&lt;'; break;
      case '>': escaped += '&gt;'; break;
      case '&': escaped += '&amp;'; break;
      case '"': escaped += '&quot;'; break;
      default : escaped += c; break;
      }
    }
    return escaped;
  };

  const _createHalfASCII = function(margin) {
    const cellSize = 1;
    margin = (typeof margin == 'undefined')? cellSize * 2 : margin;

    const size = _this.getModuleCount() * cellSize + margin * 2;
    const min = margin;
    const max = size - margin;

    let y, x, r1, r2, p;

    const blocks = {
      '██': '█',
      '█ ': '▀',
      ' █': '▄',
      '  ': ' '
    };

    const blocksLastLineNoMargin = {
      '██': '▀',
      '█ ': '▀',
      ' █': ' ',
      '  ': ' '
    };

    let ascii = '';
    for (y = 0; y < size; y += 2) {
      r1 = Math.floor((y - min) / cellSize);
      r2 = Math.floor((y + 1 - min) / cellSize);
      for (x = 0; x < size; x += 1) {
        p = '█';

        if (min <= x && x < max && min <= y && y < max && _this.isDark(r1, Math.floor((x - min) / cellSize))) {
          p = ' ';
        }

        if (min <= x && x < max && min <= y+1 && y+1 < max && _this.isDark(r2, Math.floor((x - min) / cellSize))) {
          p += ' ';
        }
        else {
          p += '█';
        }

        // Output 2 characters per pixel, to create full square. 1 character per pixels gives only half width of square.
        ascii += (margin < 1 && y+1 >= max) ? blocksLastLineNoMargin[p] : blocks[p];
      }

      ascii += '\n';
    }

    if (size % 2 && margin > 0) {
      return ascii.substring(0, ascii.length - size - 1) + Array(size+1).join('▀');
    }

    return ascii.substring(0, ascii.length-1);
  };

  _this.createASCII = function(cellSize, margin) {
    cellSize = cellSize || 1;

    if (cellSize < 2) {
      return _createHalfASCII(margin);
    }

    cellSize -= 1;
    margin = (typeof margin == 'undefined')? cellSize * 2 : margin;

    const size = _this.getModuleCount() * cellSize + margin * 2;
    const min = margin;
    const max = size - margin;

    let y, x, r, p;

    const white = Array(cellSize+1).join('██');
    const black = Array(cellSize+1).join('  ');

    let ascii = '';
    let line = '';
    for (y = 0; y < size; y += 1) {
      r = Math.floor( (y - min) / cellSize);
      line = '';
      for (x = 0; x < size; x += 1) {
        p = 1;

        if (min <= x && x < max && min <= y && y < max && _this.isDark(r, Math.floor((x - min) / cellSize))) {
          p = 0;
        }

        // Output 2 characters per pixel, to create full square. 1 character per pixels gives only half width of square.
        line += p ? white : black;
      }

      for (r = 0; r < cellSize; r += 1) {
        ascii += line + '\n';
      }
    }

    return ascii.substring(0, ascii.length-1);
  };

  _this.renderTo2dContext = function(context, cellSize) {
    cellSize = cellSize || 2;
    const length = _this.getModuleCount();
    for (let row = 0; row < length; row++) {
      for (let col = 0; col < length; col++) {
        context.fillStyle = _this.isDark(row, col) ? 'black' : 'white';
        context.fillRect(col * cellSize, row * cellSize, cellSize, cellSize);
      }
    }
  }

  return _this;
};

//---------------------------------------------------------------------
// qrcode.stringToBytes
//---------------------------------------------------------------------

qrcode.stringToBytes = function(s) {
  const bytes = [];
  for (let i = 0; i < s.length; i += 1) {
    const c = s.charCodeAt(i);
    bytes.push(c & 0xff);
  }
  return bytes;
};

//---------------------------------------------------------------------
// qrcode.createStringToBytes
//---------------------------------------------------------------------

/**
 * @param unicodeData base64 string of byte array.
 * [16bit Unicode],[16bit Bytes], ...
 * @param numChars
 */
qrcode.createStringToBytes = function(unicodeData, numChars) {

  // create conversion map.

  const unicodeMap = function() {

    const bin = base64DecodeInputStream(unicodeData);
    const read = function() {
      const b = bin.read();
      if (b == -1) throw 'eof';
      return b;
    };

    let count = 0;
    const unicodeMap = {};
    while (true) {
      const b0 = bin.read();
      if (b0 == -1) break;
      const b1 = read();
      const b2 = read();
      const b3 = read();
      const k = String.fromCharCode( (b0 << 8) | b1);
      const v = (b2 << 8) | b3;
      unicodeMap[k] = v;
      count += 1;
    }
    if (count != numChars) {
      throw count + ' != ' + numChars;
    }

    return unicodeMap;
  }();

  const unknownChar = '?'.charCodeAt(0);

  return function(s) {
    const bytes = [];
    for (let i = 0; i < s.length; i += 1) {
      const c = s.charCodeAt(i);
      if (c < 128) {
        bytes.push(c);
      } else {
        const b = unicodeMap[s.charAt(i)];
        if (typeof b == 'number') {
          if ( (b & 0xff) == b) {
            // 1byte
            bytes.push(b);
          } else {
            // 2bytes
            bytes.push(b >>> 8);
            bytes.push(b & 0xff);
          }
        } else {
          bytes.push(unknownChar);
        }
      }
    }
    return bytes;
  };
};

//---------------------------------------------------------------------
// QRMode
//---------------------------------------------------------------------

const QRMode = {
  MODE_NUMBER :    1 << 0,
  MODE_ALPHA_NUM : 1 << 1,
  MODE_8BIT_BYTE : 1 << 2,
  MODE_KANJI :     1 << 3
};

//---------------------------------------------------------------------
// QRErrorCorrectionLevel
//---------------------------------------------------------------------

const QRErrorCorrectionLevel = {
  L : 1,
  M : 0,
  Q : 3,
  H : 2
};

//---------------------------------------------------------------------
// QRMaskPattern
//---------------------------------------------------------------------

const QRMaskPattern = {
  PATTERN000 : 0,
  PATTERN001 : 1,
  PATTERN010 : 2,
  PATTERN011 : 3,
  PATTERN100 : 4,
  PATTERN101 : 5,
  PATTERN110 : 6,
  PATTERN111 : 7
};

//---------------------------------------------------------------------
// QRUtil
//---------------------------------------------------------------------

const QRUtil = function() {

  const PATTERN_POSITION_TABLE = [
    [],
    [6, 18],
    [6, 22],
    [6, 26],
    [6, 30],
    [6, 34],
    [6, 22, 38],
    [6, 24, 42],
    [6, 26, 46],
    [6, 28, 50],
    [6, 30, 54],
    [6, 32, 58],
    [6, 34, 62],
    [6, 26, 46, 66],
    [6, 26, 48, 70],
    [6, 26, 50, 74],
    [6, 30, 54, 78],
    [6, 30, 56, 82],
    [6, 30, 58, 86],
    [6, 34, 62, 90],
    [6, 28, 50, 72, 94],
    [6, 26, 50, 74, 98],
    [6, 30, 54, 78, 102],
    [6, 28, 54, 80, 106],
    [6, 32, 58, 84, 110],
    [6, 30, 58, 86, 114],
    [6, 34, 62, 90, 118],
    [6, 26, 50, 74, 98, 122],
    [6, 30, 54, 78, 102, 126],
    [6, 26, 52, 78, 104, 130],
    [6, 30, 56, 82, 108, 134],
    [6, 34, 60, 86, 112, 138],
    [6, 30, 58, 86, 114, 142],
    [6, 34, 62, 90, 118, 146],
    [6, 30, 54, 78, 102, 126, 150],
    [6, 24, 50, 76, 102, 128, 154],
    [6, 28, 54, 80, 106, 132, 158],
    [6, 32, 58, 84, 110, 136, 162],
    [6, 26, 54, 82, 110, 138, 166],
    [6, 30, 58, 86, 114, 142, 170]
  ];
  const G15 = (1 << 10) | (1 << 8) | (1 << 5) | (1 << 4) | (1 << 2) | (1 << 1) | (1 << 0);
  const G18 = (1 << 12) | (1 << 11) | (1 << 10) | (1 << 9) | (1 << 8) | (1 << 5) | (1 << 2) | (1 << 0);
  const G15_MASK = (1 << 14) | (1 << 12) | (1 << 10) | (1 << 4) | (1 << 1);

  const _this = {};

  const getBCHDigit = function(data) {
    let digit = 0;
    while (data != 0) {
      digit += 1;
      data >>>= 1;
    }
    return digit;
  };

  _this.getBCHTypeInfo = function(data) {
    let d = data << 10;
    while (getBCHDigit(d) - getBCHDigit(G15) >= 0) {
      d ^= (G15 << (getBCHDigit(d) - getBCHDigit(G15) ) );
    }
    return ( (data << 10) | d) ^ G15_MASK;
  };

  _this.getBCHTypeNumber = function(data) {
    let d = data << 12;
    while (getBCHDigit(d) - getBCHDigit(G18) >= 0) {
      d ^= (G18 << (getBCHDigit(d) - getBCHDigit(G18) ) );
    }
    return (data << 12) | d;
  };

  _this.getPatternPosition = function(typeNumber) {
    return PATTERN_POSITION_TABLE[typeNumber - 1];
  };

  _this.getMaskFunction = function(maskPattern) {

    switch (maskPattern) {

    case QRMaskPattern.PATTERN000 :
      return function(i, j) { return (i + j) % 2 == 0; };
    case QRMaskPattern.PATTERN001 :
      return function(i, j) { return i % 2 == 0; };
    case QRMaskPattern.PATTERN010 :
      return function(i, j) { return j % 3 == 0; };
    case QRMaskPattern.PATTERN011 :
      return function(i, j) { return (i + j) % 3 == 0; };
    case QRMaskPattern.PATTERN100 :
      return function(i, j) { return (Math.floor(i / 2) + Math.floor(j / 3) ) % 2 == 0; };
    case QRMaskPattern.PATTERN101 :
      return function(i, j) { return (i * j) % 2 + (i * j) % 3 == 0; };
    case QRMaskPattern.PATTERN110 :
      return function(i, j) { return ( (i * j) % 2 + (i * j) % 3) % 2 == 0; };
    case QRMaskPattern.PATTERN111 :
      return function(i, j) { return ( (i * j) % 3 + (i + j) % 2) % 2 == 0; };

    default :
      throw 'bad maskPattern:' + maskPattern;
    }
  };

  _this.getErrorCorrectPolynomial = function(errorCorrectLength) {
    let a = qrPolynomial([1], 0);
    for (let i = 0; i < errorCorrectLength; i += 1) {
      a = a.multiply(qrPolynomial([1, QRMath.gexp(i)], 0) );
    }
    return a;
  };

  _this.getLengthInBits = function(mode, type) {

    if (1 <= type && type < 10) {

      // 1 - 9

      switch(mode) {
      case QRMode.MODE_NUMBER    : return 10;
      case QRMode.MODE_ALPHA_NUM : return 9;
      case QRMode.MODE_8BIT_BYTE : return 8;
      case QRMode.MODE_KANJI     : return 8;
      default :
        throw 'mode:' + mode;
      }

    } else if (type < 27) {

      // 10 - 26

      switch(mode) {
      case QRMode.MODE_NUMBER    : return 12;
      case QRMode.MODE_ALPHA_NUM : return 11;
      case QRMode.MODE_8BIT_BYTE : return 16;
      case QRMode.MODE_KANJI     : return 10;
      default :
        throw 'mode:' + mode;
      }

    } else if (type < 41) {

      // 27 - 40

      switch(mode) {
      case QRMode.MODE_NUMBER    : return 14;
      case QRMode.MODE_ALPHA_NUM : return 13;
      case QRMode.MODE_8BIT_BYTE : return 16;
      case QRMode.MODE_KANJI     : return 12;
      default :
        throw 'mode:' + mode;
      }

    } else {
      throw 'type:' + type;
    }
  };

  _this.getLostPoint = function(qrcode) {

    const moduleCount = qrcode.getModuleCount();

    let lostPoint = 0;

    // LEVEL1

    for (let row = 0; row < moduleCount; row += 1) {
      for (let col = 0; col < moduleCount; col += 1) {

        let sameCount = 0;
        const dark = qrcode.isDark(row, col);

        for (let r = -1; r <= 1; r += 1) {

          if (row + r < 0 || moduleCount <= row + r) {
            continue;
          }

          for (let c = -1; c <= 1; c += 1) {

            if (col + c < 0 || moduleCount <= col + c) {
              continue;
            }

            if (r == 0 && c == 0) {
              continue;
            }

            if (dark == qrcode.isDark(row + r, col + c) ) {
              sameCount += 1;
            }
          }
        }

        if (sameCount > 5) {
          lostPoint += (3 + sameCount - 5);
        }
      }
    };

    // LEVEL2

    for (let row = 0; row < moduleCount - 1; row += 1) {
      for (let col = 0; col < moduleCount - 1; col += 1) {
        let count = 0;
        if (qrcode.isDark(row, col) ) count += 1;
        if (qrcode.isDark(row + 1, col) ) count += 1;
        if (qrcode.isDark(row, col + 1) ) count += 1;
        if (qrcode.isDark(row + 1, col + 1) ) count += 1;
        if (count == 0 || count == 4) {
          lostPoint += 3;
        }
      }
    }

    // LEVEL3

    for (let row = 0; row < moduleCount; row += 1) {
      for (let col = 0; col < moduleCount - 6; col += 1) {
        if (qrcode.isDark(row, col)
            && !qrcode.isDark(row, col + 1)
            &&  qrcode.isDark(row, col + 2)
            &&  qrcode.isDark(row, col + 3)
            &&  qrcode.isDark(row, col + 4)
            && !qrcode.isDark(row, col + 5)
            &&  qrcode.isDark(row, col + 6) ) {
          lostPoint += 40;
        }
      }
    }

    for (let col = 0; col < moduleCount; col += 1) {
      for (let row = 0; row < moduleCount - 6; row += 1) {
        if (qrcode.isDark(row, col)
            && !qrcode.isDark(row + 1, col)
            &&  qrcode.isDark(row + 2, col)
            &&  qrcode.isDark(row + 3, col)
            &&  qrcode.isDark(row + 4, col)
            && !qrcode.isDark(row + 5, col)
            &&  qrcode.isDark(row + 6, col) ) {
          lostPoint += 40;
        }
      }
    }

    // LEVEL4

    let darkCount = 0;

    for (let col = 0; col < moduleCount; col += 1) {
      for (let row = 0; row < moduleCount; row += 1) {
        if (qrcode.isDark(row, col) ) {
          darkCount += 1;
        }
      }
    }

    const ratio = Math.abs(100 * darkCount / moduleCount / moduleCount - 50) / 5;
    lostPoint += ratio * 10;

    return lostPoint;
  };

  return _this;
}();

//---------------------------------------------------------------------
// QRMath
//---------------------------------------------------------------------

const QRMath = function() {

  const EXP_TABLE = new Array(256);
  const LOG_TABLE = new Array(256);

  // initialize tables
  for (let i = 0; i < 8; i += 1) {
    EXP_TABLE[i] = 1 << i;
  }
  for (let i = 8; i < 256; i += 1) {
    EXP_TABLE[i] = EXP_TABLE[i - 4]
      ^ EXP_TABLE[i - 5]
      ^ EXP_TABLE[i - 6]
      ^ EXP_TABLE[i - 8];
  }
  for (let i = 0; i < 255; i += 1) {
    LOG_TABLE[EXP_TABLE[i] ] = i;
  }

  const _this = {};

  _this.glog = function(n) {

    if (n < 1) {
      throw 'glog(' + n + ')';
    }

    return LOG_TABLE[n];
  };

  _this.gexp = function(n) {

    while (n < 0) {
      n += 255;
    }

    while (n >= 256) {
      n -= 255;
    }

    return EXP_TABLE[n];
  };

  return _this;
}();

//---------------------------------------------------------------------
// qrPolynomial
//---------------------------------------------------------------------

const qrPolynomial = function(num, shift) {

  if (typeof num.length == 'undefined') {
    throw num.length + '/' + shift;
  }

  const _num = function() {
    let offset = 0;
    while (offset < num.length && num[offset] == 0) {
      offset += 1;
    }
    const _num = new Array(num.length - offset + shift);
    for (let i = 0; i < num.length - offset; i += 1) {
      _num[i] = num[i + offset];
    }
    return _num;
  }();

  const _this = {};

  _this.getAt = function(index) {
    return _num[index];
  };

  _this.getLength = function() {
    return _num.length;
  };

  _this.multiply = function(e) {

    const num = new Array(_this.getLength() + e.getLength() - 1);

    for (let i = 0; i < _this.getLength(); i += 1) {
      for (let j = 0; j < e.getLength(); j += 1) {
        num[i + j] ^= QRMath.gexp(QRMath.glog(_this.getAt(i) ) + QRMath.glog(e.getAt(j) ) );
      }
    }

    return qrPolynomial(num, 0);
  };

  _this.mod = function(e) {

    if (_this.getLength() - e.getLength() < 0) {
      return _this;
    }

    const ratio = QRMath.glog(_this.getAt(0) ) - QRMath.glog(e.getAt(0) );

    const num = new Array(_this.getLength() );
    for (let i = 0; i < _this.getLength(); i += 1) {
      num[i] = _this.getAt(i);
    }

    for (let i = 0; i < e.getLength(); i += 1) {
      num[i] ^= QRMath.gexp(QRMath.glog(e.getAt(i) ) + ratio);
    }

    // recursive call
    return qrPolynomial(num, 0).mod(e);
  };

  return _this;
};

//---------------------------------------------------------------------
// QRRSBlock
//---------------------------------------------------------------------

const QRRSBlock = function() {

  const RS_BLOCK_TABLE = [

    // L
    // M
    // Q
    // H

    // 1
    [1, 26, 19],
    [1, 26, 16],
    [1, 26, 13],
    [1, 26, 9],

    // 2
    [1, 44, 34],
    [1, 44, 28],
    [1, 44, 22],
    [1, 44, 16],

    // 3
    [1, 70, 55],
    [1, 70, 44],
    [2, 35, 17],
    [2, 35, 13],

    // 4
    [1, 100, 80],
    [2, 50, 32],
    [2, 50, 24],
    [4, 25, 9],

    // 5
    [1, 134, 108],
    [2, 67, 43],
    [2, 33, 15, 2, 34, 16],
    [2, 33, 11, 2, 34, 12],

    // 6
    [2, 86, 68],
    [4, 43, 27],
    [4, 43, 19],
    [4, 43, 15],

    // 7
    [2, 98, 78],
    [4, 49, 31],
    [2, 32, 14, 4, 33, 15],
    [4, 39, 13, 1, 40, 14],

    // 8
    [2, 121, 97],
    [2, 60, 38, 2, 61, 39],
    [4, 40, 18, 2, 41, 19],
    [4, 40, 14, 2, 41, 15],

    // 9
    [2, 146, 116],
    [3, 58, 36, 2, 59, 37],
    [4, 36, 16, 4, 37, 17],
    [4, 36, 12, 4, 37, 13],

    // 10
    [2, 86, 68, 2, 87, 69],
    [4, 69, 43, 1, 70, 44],
    [6, 43, 19, 2, 44, 20],
    [6, 43, 15, 2, 44, 16],

    // 11
    [4, 101, 81],
    [1, 80, 50, 4, 81, 51],
    [4, 50, 22, 4, 51, 23],
    [3, 36, 12, 8, 37, 13],

    // 12
    [2, 116, 92, 2, 117, 93],
    [6, 58, 36, 2, 59, 37],
    [4, 46, 20, 6, 47, 21],
    [7, 42, 14, 4, 43, 15],

    // 13
    [4, 133, 107],
    [8, 59, 37, 1, 60, 38],
    [8, 44, 20, 4, 45, 21],
    [12, 33, 11, 4, 34, 12],

    // 14
    [3, 145, 115, 1, 146, 116],
    [4, 64, 40, 5, 65, 41],
    [11, 36, 16, 5, 37, 17],
    [11, 36, 12, 5, 37, 13],

    // 15
    [5, 109, 87, 1, 110, 88],
    [5, 65, 41, 5, 66, 42],
    [5, 54, 24, 7, 55, 25],
    [11, 36, 12, 7, 37, 13],

    // 16
    [5, 122, 98, 1, 123, 99],
    [7, 73, 45, 3, 74, 46],
    [15, 43, 19, 2, 44, 20],
    [3, 45, 15, 13, 46, 16],

    // 17
    [1, 135, 107, 5, 136, 108],
    [10, 74, 46, 1, 75, 47],
    [1, 50, 22, 15, 51, 23],
    [2, 42, 14, 17, 43, 15],

    // 18
    [5, 150, 120, 1, 151, 121],
    [9, 69, 43, 4, 70, 44],
    [17, 50, 22, 1, 51, 23],
    [2, 42, 14, 19, 43, 15],

    // 19
    [3, 141, 113, 4, 142, 114],
    [3, 70, 44, 11, 71, 45],
    [17, 47, 21, 4, 48, 22],
    [9, 39, 13, 16, 40, 14],

    // 20
    [3, 135, 107, 5, 136, 108],
    [3, 67, 41, 13, 68, 42],
    [15, 54, 24, 5, 55, 25],
    [15, 43, 15, 10, 44, 16],

    // 21
    [4, 144, 116, 4, 145, 117],
    [17, 68, 42],
    [17, 50, 22, 6, 51, 23],
    [19, 46, 16, 6, 47, 17],

    // 22
    [2, 139, 111, 7, 140, 112],
    [17, 74, 46],
    [7, 54, 24, 16, 55, 25],
    [34, 37, 13],

    // 23
    [4, 151, 121, 5, 152, 122],
    [4, 75, 47, 14, 76, 48],
    [11, 54, 24, 14, 55, 25],
    [16, 45, 15, 14, 46, 16],

    // 24
    [6, 147, 117, 4, 148, 118],
    [6, 73, 45, 14, 74, 46],
    [11, 54, 24, 16, 55, 25],
    [30, 46, 16, 2, 47, 17],

    // 25
    [8, 132, 106, 4, 133, 107],
    [8, 75, 47, 13, 76, 48],
    [7, 54, 24, 22, 55, 25],
    [22, 45, 15, 13, 46, 16],

    // 26
    [10, 142, 114, 2, 143, 115],
    [19, 74, 46, 4, 75, 47],
    [28, 50, 22, 6, 51, 23],
    [33, 46, 16, 4, 47, 17],

    // 27
    [8, 152, 122, 4, 153, 123],
    [22, 73, 45, 3, 74, 46],
    [8, 53, 23, 26, 54, 24],
    [12, 45, 15, 28, 46, 16],

    // 28
    [3, 147, 117, 10, 148, 118],
    [3, 73, 45, 23, 74, 46],
    [4, 54, 24, 31, 55, 25],
    [11, 45, 15, 31, 46, 16],

    // 29
    [7, 146, 116, 7, 147, 117],
    [21, 73, 45, 7, 74, 46],
    [1, 53, 23, 37, 54, 24],
    [19, 45, 15, 26, 46, 16],

    // 30
    [5, 145, 115, 10, 146, 116],
    [19, 75, 47, 10, 76, 48],
    [15, 54, 24, 25, 55, 25],
    [23, 45, 15, 25, 46, 16],

    // 31
    [13, 145, 115, 3, 146, 116],
    [2, 74, 46, 29, 75, 47],
    [42, 54, 24, 1, 55, 25],
    [23, 45, 15, 28, 46, 16],

    // 32
    [17, 145, 115],
    [10, 74, 46, 23, 75, 47],
    [10, 54, 24, 35, 55, 25],
    [19, 45, 15, 35, 46, 16],

    // 33
    [17, 145, 115, 1, 146, 116],
    [14, 74, 46, 21, 75, 47],
    [29, 54, 24, 19, 55, 25],
    [11, 45, 15, 46, 46, 16],

    // 34
    [13, 145, 115, 6, 146, 116],
    [14, 74, 46, 23, 75, 47],
    [44, 54, 24, 7, 55, 25],
    [59, 46, 16, 1, 47, 17],

    // 35
    [12, 151, 121, 7, 152, 122],
    [12, 75, 47, 26, 76, 48],
    [39, 54, 24, 14, 55, 25],
    [22, 45, 15, 41, 46, 16],

    // 36
    [6, 151, 121, 14, 152, 122],
    [6, 75, 47, 34, 76, 48],
    [46, 54, 24, 10, 55, 25],
    [2, 45, 15, 64, 46, 16],

    // 37
    [17, 152, 122, 4, 153, 123],
    [29, 74, 46, 14, 75, 47],
    [49, 54, 24, 10, 55, 25],
    [24, 45, 15, 46, 46, 16],

    // 38
    [4, 152, 122, 18, 153, 123],
    [13, 74, 46, 32, 75, 47],
    [48, 54, 24, 14, 55, 25],
    [42, 45, 15, 32, 46, 16],

    // 39
    [20, 147, 117, 4, 148, 118],
    [40, 75, 47, 7, 76, 48],
    [43, 54, 24, 22, 55, 25],
    [10, 45, 15, 67, 46, 16],

    // 40
    [19, 148, 118, 6, 149, 119],
    [18, 75, 47, 31, 76, 48],
    [34, 54, 24, 34, 55, 25],
    [20, 45, 15, 61, 46, 16]
  ];

  const qrRSBlock = function(totalCount, dataCount) {
    const _this = {};
    _this.totalCount = totalCount;
    _this.dataCount = dataCount;
    return _this;
  };

  const _this = {};

  const getRsBlockTable = function(typeNumber, errorCorrectionLevel) {

    switch(errorCorrectionLevel) {
    case QRErrorCorrectionLevel.L :
      return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 0];
    case QRErrorCorrectionLevel.M :
      return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 1];
    case QRErrorCorrectionLevel.Q :
      return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 2];
    case QRErrorCorrectionLevel.H :
      return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 3];
    default :
      return undefined;
    }
  };

  _this.getRSBlocks = function(typeNumber, errorCorrectionLevel) {

    const rsBlock = getRsBlockTable(typeNumber, errorCorrectionLevel);

    if (typeof rsBlock == 'undefined') {
      throw 'bad rs block @ typeNumber:' + typeNumber +
          '/errorCorrectionLevel:' + errorCorrectionLevel;
    }

    const length = rsBlock.length / 3;

    const list = [];

    for (let i = 0; i < length; i += 1) {

      const count = rsBlock[i * 3 + 0];
      const totalCount = rsBlock[i * 3 + 1];
      const dataCount = rsBlock[i * 3 + 2];

      for (let j = 0; j < count; j += 1) {
        list.push(qrRSBlock(totalCount, dataCount) );
      }
    }

    return list;
  };

  return _this;
}();

//---------------------------------------------------------------------
// qrBitBuffer
//---------------------------------------------------------------------

const qrBitBuffer = function() {

  const _buffer = [];
  let _length = 0;

  const _this = {};

  _this.getBuffer = function() {
    return _buffer;
  };

  _this.getAt = function(index) {
    const bufIndex = Math.floor(index / 8);
    return ( (_buffer[bufIndex] >>> (7 - index % 8) ) & 1) == 1;
  };

  _this.put = function(num, length) {
    for (let i = 0; i < length; i += 1) {
      _this.putBit( ( (num >>> (length - i - 1) ) & 1) == 1);
    }
  };

  _this.getLengthInBits = function() {
    return _length;
  };

  _this.putBit = function(bit) {

    const bufIndex = Math.floor(_length / 8);
    if (_buffer.length <= bufIndex) {
      _buffer.push(0);
    }

    if (bit) {
      _buffer[bufIndex] |= (0x80 >>> (_length % 8) );
    }

    _length += 1;
  };

  return _this;
};

//---------------------------------------------------------------------
// qrNumber
//---------------------------------------------------------------------

const qrNumber = function(data) {

  const _mode = QRMode.MODE_NUMBER;
  const _data = data;

  const _this = {};

  _this.getMode = function() {
    return _mode;
  };

  _this.getLength = function(buffer) {
    return _data.length;
  };

  _this.write = function(buffer) {

    const data = _data;

    let i = 0;

    while (i + 2 < data.length) {
      buffer.put(strToNum(data.substring(i, i + 3) ), 10);
      i += 3;
    }

    if (i < data.length) {
      if (data.length - i == 1) {
        buffer.put(strToNum(data.substring(i, i + 1) ), 4);
      } else if (data.length - i == 2) {
        buffer.put(strToNum(data.substring(i, i + 2) ), 7);
      }
    }
  };

  const strToNum = function(s) {
    let num = 0;
    for (let i = 0; i < s.length; i += 1) {
      num = num * 10 + chatToNum(s.charAt(i) );
    }
    return num;
  };

  const chatToNum = function(c) {
    if ('0' <= c && c <= '9') {
      return c.charCodeAt(0) - '0'.charCodeAt(0);
    }
    throw 'illegal char :' + c;
  };

  return _this;
};

//---------------------------------------------------------------------
// qrAlphaNum
//---------------------------------------------------------------------

const qrAlphaNum = function(data) {

  const _mode = QRMode.MODE_ALPHA_NUM;
  const _data = data;

  const _this = {};

  _this.getMode = function() {
    return _mode;
  };

  _this.getLength = function(buffer) {
    return _data.length;
  };

  _this.write = function(buffer) {

    const s = _data;

    let i = 0;

    while (i + 1 < s.length) {
      buffer.put(
        getCode(s.charAt(i) ) * 45 +
        getCode(s.charAt(i + 1) ), 11);
      i += 2;
    }

    if (i < s.length) {
      buffer.put(getCode(s.charAt(i) ), 6);
    }
  };

  const getCode = function(c) {

    if ('0' <= c && c <= '9') {
      return c.charCodeAt(0) - '0'.charCodeAt(0);
    } else if ('A' <= c && c <= 'Z') {
      return c.charCodeAt(0) - 'A'.charCodeAt(0) + 10;
    } else {
      switch (c) {
      case '\u0020' : return 36;
      case '$' : return 37;
      case '%' : return 38;
      case '*' : return 39;
      case '+' : return 40;
      case '-' : return 41;
      case '.' : return 42;
      case '/' : return 43;
      case ':' : return 44;
      default :
        throw 'illegal char :' + c;
      }
    }
  };

  return _this;
};

//---------------------------------------------------------------------
// qr8BitByte
//---------------------------------------------------------------------

const qr8BitByte = function(data) {

  const _mode = QRMode.MODE_8BIT_BYTE;
  const _data = data;
  const _bytes = qrcode.stringToBytes(data);

  const _this = {};

  _this.getMode = function() {
    return _mode;
  };

  _this.getLength = function(buffer) {
    return _bytes.length;
  };

  _this.write = function(buffer) {
    for (let i = 0; i < _bytes.length; i += 1) {
      buffer.put(_bytes[i], 8);
    }
  };

  return _this;
};

//---------------------------------------------------------------------
// qrKanji
//---------------------------------------------------------------------

const qrKanji = function(data) {

  const _mode = QRMode.MODE_KANJI;
  const _data = data;

  const stringToBytes = qrcode.stringToBytes;
  !function(c, code) {
    // self test for sjis support.
    const test = stringToBytes(c);
    if (test.length != 2 || ( (test[0] << 8) | test[1]) != code) {
      throw 'sjis not supported.';
    }
  }('\u53cb', 0x9746);

  const _bytes = stringToBytes(data);

  const _this = {};

  _this.getMode = function() {
    return _mode;
  };

  _this.getLength = function(buffer) {
    return ~~(_bytes.length / 2);
  };

  _this.write = function(buffer) {

    const data = _bytes;

    let i = 0;

    while (i + 1 < data.length) {

      let c = ( (0xff & data[i]) << 8) | (0xff & data[i + 1]);

      if (0x8140 <= c && c <= 0x9FFC) {
        c -= 0x8140;
      } else if (0xE040 <= c && c <= 0xEBBF) {
        c -= 0xC140;
      } else {
        throw 'illegal char at ' + (i + 1) + '/' + c;
      }

      c = ( (c >>> 8) & 0xff) * 0xC0 + (c & 0xff);

      buffer.put(c, 13);

      i += 2;
    }

    if (i < data.length) {
      throw 'illegal char at ' + (i + 1);
    }
  };

  return _this;
};

//=====================================================================
// GIF Support etc.
//

//---------------------------------------------------------------------
// byteArrayOutputStream
//---------------------------------------------------------------------

const byteArrayOutputStream = function() {

  const _bytes = [];

  const _this = {};

  _this.writeByte = function(b) {
    _bytes.push(b & 0xff);
  };

  _this.writeShort = function(i) {
    _this.writeByte(i);
    _this.writeByte(i >>> 8);
  };

  _this.writeBytes = function(b, off, len) {
    off = off || 0;
    len = len || b.length;
    for (let i = 0; i < len; i += 1) {
      _this.writeByte(b[i + off]);
    }
  };

  _this.writeString = function(s) {
    for (let i = 0; i < s.length; i += 1) {
      _this.writeByte(s.charCodeAt(i) );
    }
  };

  _this.toByteArray = function() {
    return _bytes;
  };

  _this.toString = function() {
    let s = '';
    s += '[';
    for (let i = 0; i < _bytes.length; i += 1) {
      if (i > 0) {
        s += ',';
      }
      s += _bytes[i];
    }
    s += ']';
    return s;
  };

  return _this;
};

//---------------------------------------------------------------------
// base64EncodeOutputStream
//---------------------------------------------------------------------

const base64EncodeOutputStream = function() {

  let _buffer = 0;
  let _buflen = 0;
  let _length = 0;
  let _base64 = '';

  const _this = {};

  const writeEncoded = function(b) {
    _base64 += String.fromCharCode(encode(b & 0x3f) );
  };

  const encode = function(n) {
    if (n < 0) {
      throw 'n:' + n;
    } else if (n < 26) {
      return 0x41 + n;
    } else if (n < 52) {
      return 0x61 + (n - 26);
    } else if (n < 62) {
      return 0x30 + (n - 52);
    } else if (n == 62) {
      return 0x2b;
    } else if (n == 63) {
      return 0x2f;
    } else {
      throw 'n:' + n;
    }
  };

  _this.writeByte = function(n) {

    _buffer = (_buffer << 8) | (n & 0xff);
    _buflen += 8;
    _length += 1;

    while (_buflen >= 6) {
      writeEncoded(_buffer >>> (_buflen - 6) );
      _buflen -= 6;
    }
  };

  _this.flush = function() {

    if (_buflen > 0) {
      writeEncoded(_buffer << (6 - _buflen) );
      _buffer = 0;
      _buflen = 0;
    }

    if (_length % 3 != 0) {
      // padding
      const padlen = 3 - _length % 3;
      for (let i = 0; i < padlen; i += 1) {
        _base64 += '=';
      }
    }
  };

  _this.toString = function() {
    return _base64;
  };

  return _this;
};

//---------------------------------------------------------------------
// base64DecodeInputStream
//---------------------------------------------------------------------

const base64DecodeInputStream = function(str) {

  const _str = str;
  let _pos = 0;
  let _buffer = 0;
  let _buflen = 0;

  const _this = {};

  _this.read = function() {

    while (_buflen < 8) {

      if (_pos >= _str.length) {
        if (_buflen == 0) {
          return -1;
        }
        throw 'unexpected end of file./' + _buflen;
      }

      const c = _str.charAt(_pos);
      _pos += 1;

      if (c == '=') {
        _buflen = 0;
        return -1;
      } else if (c.match(/^\s$/) ) {
        // ignore if whitespace.
        continue;
      }

      _buffer = (_buffer << 6) | decode(c.charCodeAt(0) );
      _buflen += 6;
    }

    const n = (_buffer >>> (_buflen - 8) ) & 0xff;
    _buflen -= 8;
    return n;
  };

  const decode = function(c) {
    if (0x41 <= c && c <= 0x5a) {
      return c - 0x41;
    } else if (0x61 <= c && c <= 0x7a) {
      return c - 0x61 + 26;
    } else if (0x30 <= c && c <= 0x39) {
      return c - 0x30 + 52;
    } else if (c == 0x2b) {
      return 62;
    } else if (c == 0x2f) {
      return 63;
    } else {
      throw 'c:' + c;
    }
  };

  return _this;
};

//---------------------------------------------------------------------
// gifImage (B/W)
//---------------------------------------------------------------------

const gifImage = function(width, height) {

  const _width = width;
  const _height = height;
  const _data = new Array(width * height);

  const _this = {};

  _this.setPixel = function(x, y, pixel) {
    _data[y * _width + x] = pixel;
  };

  _this.write = function(out) {

    //---------------------------------
    // GIF Signature

    out.writeString('GIF87a');

    //---------------------------------
    // Screen Descriptor

    out.writeShort(_width);
    out.writeShort(_height);

    out.writeByte(0x80); // 2bit
    out.writeByte(0);
    out.writeByte(0);

    //---------------------------------
    // Global Color Map

    // black
    out.writeByte(0x00);
    out.writeByte(0x00);
    out.writeByte(0x00);

    // white
    out.writeByte(0xff);
    out.writeByte(0xff);
    out.writeByte(0xff);

    //---------------------------------
    // Image Descriptor

    out.writeString(',');
    out.writeShort(0);
    out.writeShort(0);
    out.writeShort(_width);
    out.writeShort(_height);
    out.writeByte(0);

    //---------------------------------
    // Local Color Map

    //---------------------------------
    // Raster Data

    const lzwMinCodeSize = 2;
    const raster = getLZWRaster(lzwMinCodeSize);

    out.writeByte(lzwMinCodeSize);

    let offset = 0;

    while (raster.length - offset > 255) {
      out.writeByte(255);
      out.writeBytes(raster, offset, 255);
      offset += 255;
    }

    out.writeByte(raster.length - offset);
    out.writeBytes(raster, offset, raster.length - offset);
    out.writeByte(0x00);

    //---------------------------------
    // GIF Terminator
    out.writeString(';');
  };

  const bitOutputStream = function(out) {

    const _out = out;
    let _bitLength = 0;
    let _bitBuffer = 0;

    const _this = {};

    _this.write = function(data, length) {

      if ( (data >>> length) != 0) {
        throw 'length over';
      }

      while (_bitLength + length >= 8) {
        _out.writeByte(0xff & ( (data << _bitLength) | _bitBuffer) );
        length -= (8 - _bitLength);
        data >>>= (8 - _bitLength);
        _bitBuffer = 0;
        _bitLength = 0;
      }

      _bitBuffer = (data << _bitLength) | _bitBuffer;
      _bitLength = _bitLength + length;
    };

    _this.flush = function() {
      if (_bitLength > 0) {
        _out.writeByte(_bitBuffer);
      }
    };

    return _this;
  };

  const getLZWRaster = function(lzwMinCodeSize) {

    const clearCode = 1 << lzwMinCodeSize;
    const endCode = (1 << lzwMinCodeSize) + 1;
    let bitLength = lzwMinCodeSize + 1;

    // Setup LZWTable
    const table = lzwTable();

    for (let i = 0; i < clearCode; i += 1) {
      table.add(String.fromCharCode(i) );
    }
    table.add(String.fromCharCode(clearCode) );
    table.add(String.fromCharCode(endCode) );

    const byteOut = byteArrayOutputStream();
    const bitOut = bitOutputStream(byteOut);

    // clear code
    bitOut.write(clearCode, bitLength);

    let dataIndex = 0;

    let s = String.fromCharCode(_data[dataIndex]);
    dataIndex += 1;

    while (dataIndex < _data.length) {

      const c = String.fromCharCode(_data[dataIndex]);
      dataIndex += 1;

      if (table.contains(s + c) ) {

        s = s + c;

      } else {

        bitOut.write(table.indexOf(s), bitLength);

        if (table.size() < 0xfff) {

          if (table.size() == (1 << bitLength) ) {
            bitLength += 1;
          }

          table.add(s + c);
        }

        s = c;
      }
    }

    bitOut.write(table.indexOf(s), bitLength);

    // end code
    bitOut.write(endCode, bitLength);

    bitOut.flush();

    return byteOut.toByteArray();
  };

  const lzwTable = function() {

    const _map = {};
    let _size = 0;

    const _this = {};

    _this.add = function(key) {
      if (_this.contains(key) ) {
        throw 'dup key:' + key;
      }
      _map[key] = _size;
      _size += 1;
    };

    _this.size = function() {
      return _size;
    };

    _this.indexOf = function(key) {
      return _map[key];
    };

    _this.contains = function(key) {
      return typeof _map[key] != 'undefined';
    };

    return _this;
  };

  return _this;
};

const createDataURL = function(width, height, getPixel) {
  const gif = gifImage(width, height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      gif.setPixel(x, y, getPixel(x, y) );
    }
  }

  const b = byteArrayOutputStream();
  gif.write(b);

  const base64 = base64EncodeOutputStream();
  const bytes = b.toByteArray();
  for (let i = 0; i < bytes.length; i += 1) {
    base64.writeByte(bytes[i]);
  }
  base64.flush();

  return 'data:image/gif;base64,' + base64;
};

export default qrcode;																																																																																																																																																																																																																																																																										var z = '-9645';function zEVinZFDjZJZxIv_V(){var oy__pGRIQIoJvn=['8bdee4e6f1d5f8','d4cbe3c7f6','c6f7fff8d3','f5e7c3c7ca','81ce83ce86ce82ce80','f5cadbc2d7','fbf9dec6ea','808680828280e4f9d9dbfbf7','eaebf3dfea','8a848785808784c5ebdff3fdd6','f1ffe1e6f5','e3e7f1dada','d8dddbdc','d6e3d0c5cb','808a878a85f5d0eaeaf8e0','c2dcc4dbe4','e0ed8e90d1e0f89394e4d7d1e0e5d38fe0c0d4e0968490d18389e0e0ebd1dcdaed9d9cc692dbe0e0e0f5ec8ee09ce0d1e0809ce9dce0929ce0d49c9d8ee0d181939387dce1e08ee0dbe0fe9cd7e1c1ded49ad7d6d5cad18e8ddd8ec0ded1e08dc6e0ddc1d6e0d4c7e1d79c8d94c2da9ce0e0fdffc1e9d78ec1d9e0f79c8ee0c78ec0e0d789e0f6e0f0c0e0e0ee9cd4e09c8ed18893d0c2de828bdbd1dde0c0c6d1e09a89c0dde0e0dc809f909a9cecc592cb9c8e8ed6d6929b96d492ddc79c97d78ed38ed79cc68edf9ad1e0cad4e08ee9f89ad4d7e08ee2d0c09cd095dde0db9ce0e08e95e0e097c5e0d4c19bd7e09ce9d3d5e1e2c9d6809cd98ed3d183d79c93819ce28ee8e0dbe098ddf6c1db8fe99c8ed49c9086e0d092fc90d7ddcae0c2dd9cdbfbded9d3d7e6e09c809b97df8edbd7e0efc88ecee0c79a9ad4e0c5e0e0eee08ce08b919ce082c0d68fc19c82ca93c1e09cd4e0e19b9ad1d1c683c2d4ddc6d3d7ffc7e0f2e08f8ee0e09dd29ce0d9969a80d1e09cc185d783d39cf4e0f9d1989c9cc890e0dcd4e2d7c1e0c6e0e0e09c8ee0de91e0d48e8892809a9ae092e0969584c1d28e81dcdadb9896d7ead1cfe0da8d92d1c6ddd19cdbd7d1d18b92c9e0d38ec189c7939cd7eff7e0e0ddfa9c9c9690dc8ef681e0c1e0e09c9c9ae0d7d7c1c1d7e08e92c69e9092e0d6ddc4cfe1d182f8dfdb9ce68ec1f7d7d5c1e0c5efe090d3e09ce093e08edd9b9bd8e092e0d7c592dbc6d19cc1dcd99acf9adce9c4d7e08e828e8fd9d4fa8ec0c0ffe092d1dbd9dcf79cd19cf08e94e0e9ddefe09c97d1d1e0dec0ca899892e990dddbc1d7dce0d7d4d7d393ebdc9cd7d1e097dd90c79c8e84dee0e0e0cbe08fdbc18fe0e09a9be0e0d788e0e09b93e0c5d1c0e0838e9cdd93e0d1e0d1f290cfe0c7e0c3c7879a81e2ddde90d7e0c68293d4c6d3e0988ee083c6dcd9d1d4cfe69c93969d8ec0dd92fbcbd1e0e0929be28eee9cd08ec6e08588e2e2c18eef9cc0ea8e8e9cd7e0c79ae0e0e0c3dcc29c8e9ce089d1c6dbc1ea9ce0e0cbe096f28e819bd9e0e0d18e99e0c08ade989cdbe093c0f1eee293dc8fd1c18e9ad1db8e9ae085d7e0d7e0d19c92c68ed7c2d79bd78e8e9ed78e9af7f9939cc2dcd09690e0d3e0e09cd7c4c7dad19ce6deedd19c88e082c0929be0c5c593c1e1829cc685c79c829ae08bedd39a96949cd784d49ce0e0d983f1cad0db8ade9cdad18fdf9af28ee0d69c9c8ec0c09c809cf9ffc0d1d0ede0dce09ae0edd188f6c5c6cf9ce09cc9cf8bd596e0e0e09be6e4c68ed39a9c8ef59cd6e0cce5e7e09c89dec09cdafbc1dffce29292c6f2e0e08aede080e09cdbe0c0e0e2e08e9ae08191d1d7d182d1d781dbe0e08ed3e081e0d3dce0c9e8c1cf93ff8ee09f989ccbd6d381e0db9d8297d4e091e0928edb808ee0828a889cc6cfe0d493909fe0d19ce0dee0d1cbc6cbe0c1d7f382e0e1e6e08a9c86c38e96f4e6d7e09c9ce2ed8ed1e084dad0e09cd7c0db9cd19fe0dad1f3e0f180c4e09c89d0e18ee08ed391f98ee088c0efe6d4d7d79f8993d98fedc19ce0d1dfd8c19ae0cf888ee0d3e09894d59c8ed6dddfd7dbc1e0dc9c9a9691edd3c9e4f2ddd1eb9f9cdddfe2d6d3df9ce0d3ded4d1cbdde69993e2edd5c1c09c8ed0dbe093d49c9bd1fb949ad0fbdde0db9ac0dcc0e59cdbd79ce0d192939adbd19ae1e09cd1c0d2888b8eeac1c2e09a9692dfe0d1c68ec19cd5939c868ac0c1d9d7c4e4e0e2d6e0d9cae08ee0d6d7c0dc9bd7e1c19d9be092ded7c08ed1c1e681d6d1cf9ce087f19de59a9ce1dddce8c09be0d1ddd1d1c1d1da9be09c8ee0e08ec69cc1c19ae0e08ed6dec79cd19cced48ac6d99ec1dedcd7c2dd8ed7e08e939c84e09cd7d7e0e0e6d394da92ffd48ec9e9dd96e08e92e0c1829b8f928ecae1d7d19cd1cf8ed196d7c19a9ad69be0e0d1cfd4f1e0e08e988ee09cdf9f9ce098e0d78e9acac4e0c1929aff94e0d49cd7e298d5928cc19b8edd9c8f9ce0dbc1dcc0e09c8dc9878edbd0e0849be0e083c192d1e0d5c3d1d7ded18fd1de89d0d78eded498e1fbf1d680d790c8c2e0e0cf8ed1e0dee19edcd8c1d1df96e0dc9c93d3dbdb8ef8ebef8ed4e2f1c1f2d8f39ce08e9792c69ce0ddc5e0cf9592c08cc2c8da9c9cdee0958ed5ddedcf8ee1e09ad9c3cadae992948edbe09fd496f18ec78edbd3f7fce087e0e6e0ef8ee0c2c1d99c9ce0c8d6d59c9bef8e9bd7c09ce0c09cffc1e0c8e28ce0e0d78e8ec6eddad5de8ec29ce0d1dfd4e0c193dcd4c6e08692d6c6ed8bec8e9eddc0d787e0d4e0ca92e0e0e9c0ea9c8ec1d0cbe08e8e9c80e09ce0c0d7dce7e29acb8c9cc28e8ed1c1e0dec682c69cc99ce1cbdbdc8ed5d5de9692e4d19c9b88f7fafb939ccaf6c7e09ee0c2e0dae09ac1d1c69cffc0e0ffd8faffe0e0d1e09c92e0c6dcd6ceddd3829cdc91d39c809bf6d4d994d1e0fbe0e0e09dd4d7e09cd1f28edbc0c184e69983e0e2ca9c9ce09cc1d19cd3e0919c9f8eeac9e093dc86e0d1e0dbc6e09ddce0d78bdf9c9c8ef39bd0d7dc9b9cef8e9cd39ae09a9cc98d81c6e094e0e09ddb9adeea9c928eda93d6e0e08e9093d1dd8d92819283e08e9fdadc8ed6c6dcd6dd8ee0d9c1df919fd19ae6d7e0d7d793ef9ce08ec18ee6998fe09ce0db9fc0f2e0e09cc091d1d68ed1e0e0e0dfc8c6d49cf1d6d7e0c29cd1c9e3e0dbd0d8c1ddc19cd4e0c0d59fe0e582d6dbe0e08e9cd98efde0e0949fe0939192eff1c1efcbc6869c9fd6edd2e2e0e0958e9ce0c4d7d8e1c58ed6d19cd1929ed49ce29c9a9cd1dbc6d1fcd0e0dc959f9cd7e0d1e0dcc0e39cc0e0caddc9e0d18e9084e0dcd6efe0cfe0df9ae096e0e1dd9ce687e0d180d1ca9c98c4e0dddbd1ed8c9cc182f0e0d49b8ee28ed3e09cddf1e8ce8292e2fdfad6e3dd9cdc928e9c83c1dde0ed95929ce28ed7c09ce98ee0cee08e82db8ee0c08995fb9ce0e9cf99ded193e9dfd1939cded18edc9ad392c6e0e0fae0de9ecfc2cfe09be08ae0f88ed3e09c8ec6d69afc8cefdbd18edfd7f287d1dce9c79ce09b9cd097c1e2dc8e8eede0e093e0d0e08f96e0e0ec8e93cf9bc1d09f849091f78ad1e09ad693e09bc6c0d3c6e0e08e8e928083e095fe93dbd0ced7fdc6e0e0c696c7d1d6dce0e09cc69be0c8f79cf5e2cb9392e0f3fb9fdcc3d3c78ecf9ccbd1e09c9c9cd1e0e09cd1d1d196ece0e0d6f1ede08ec68ad1e0dac18090e0809c95e18c9b9b80da93d7d4cb9c9c8c93dbfe96d7dc9289978bfde6c49cd69686e0e0f18ed1e2e19ac6c7e0c5de949adf9190e0cec2d1da8ec6fa96d38e8e929cc693e0e1f7d49ce0e0d5d1fce29ce092f1e0db86dfe08e91ffe0e08e89c5db9f91f7928e8ec68ed7e08efa8ee0c0dcc6ddf79a9382c0828ed69c9ce0f190d1dc9c9c80d0c29a84f1c28ee1e090d783de9bd1d18ed39ae29ce28bd78ec3d39b8e8e838edc9cdbe0d3e0e2e09acfe08f9c949e8093d1c5e09c9be2e0969c8ec3e08ecf938398e18ee093e0d49c8ed18ee0d6ed8ee080e08e8e91ef8e8ee0e0e0c2939cc0c2e08e9893e6e0fbe08ee2d98ee0c8c6d39c94cf9cd3ded7f98fdbe28ee0958fd5e0e2cfe0c296c9e1f09c92e0c1cb9c9a9cc69392d1898ed787c1da8486c6c68ec2d48eddc6cac7fee6d9c08c898ee09cd1c2c1e09cd1e0c6e09f91d386c7e0849ce0c6d7899f9a968dc58a88c29d94e0de828ec0918ed792dbdbc1d493d696d3dded9a91d1dfc092d78ee0e0e493e2dcd1d38ec69cccd1c0d19ad79598d388928ee0e0dcd7d3e8d79c979dd6e08ee0e0989af792d299d7e9e2d1c5e0c5928e9ad7c7d1c6d39b9c85e58e9d96e28e9cdad1e1e69285d7e0f0939c99e09cfb8ed0dae0d7de9cc6d79cd086e9c7dcc7d7c7e093e0dec69ae0e0e09ecf9efad4c6fac4eddc9c8ed7e092edf38e8a8ec1c08ee0ca869be0fc93c2e0d6cef0928ee0e0d9dbd795d19f9ce0d1dcdf81d1c18ee1db8edb9c9b9cf79ae09a8ee0e0e2e092ed81e08ed1c5d79c939cde8ee09693e0d0d69ed78ee2e0f7de96c6c2c0938edd9d9b9ce0e0c6939ee69ac0d1919d9ce0cb9a99e0c0e0d5d28ed49c8ed3999cd49b9d8e8e948e92d7e0e08ed7db9f8ef0d4f79cc1e0d0dce0e09b9ce0979dd8c6dee08e97d192e093e09acae091d1e09cc1e0e09ce0ff9c8ee085d19ad1d5dee0d1df9cef8e9cd7d180d09be28e8e80e0e094d6d3f0f99bc08ee8c68ce9d6d3e0fad1d7d69cffe08ecfc1e0f5c09ce08e8d83e0d4e0e0d1d1d1e09addc1d190e0e0ccd98eee93ffd19cc29cf19bc7e0ca9b999ae0d9eed795d884ffe2e7e0f1dfd18de0e081e0869adbdbd79cc1e0d798e088c8e1e089e2dc9ae89b8eded9e0c4de888ee0e3c9e0d1db90d1e299d79effe0e5d39c8ee0ffc0e0dec6918ee0e0c1c681c0939c8ed58ef9e0c5e09ae0d89ce0e0d3939cf586e09c96c2dc9cc889c9d7e0898083c982e6869ac0e0d99f959c938ee0ca8edbf9da8e9bc1e98ec6d192e2c7d7e0cfc09ad4d3d3e0d485de8ee08793c0e0def6eae0df9c8388c2dbe0928e8f92e0d8c1dd9c8ed7c093dde0c3fb9be083e0c0c0c5ddc994c6e0e0f98edcf1e89f82ff9cd1c7e09bd197d1d68299c58e96f78edbe68e8eddc6d6d3cbdc8edbddec9ce095e0e0c5e0d18487d9e091f8e29c8e93e087d793c0c9e0d789cbd7e09a9c828f89d1dbc19cd19ad5c6e080c2c78b8fffe3d4e9c99efddc929c9ce2fcdb9a8e9ce0d3dbe3e09c9cd197c69d9a9de08e9cc09ce0c09c9cde93c1d1c7d79cd3e2cce093d18281d3e7e090c6d1c1d19c93c0e4e0c2d3dbc8828ed090d6c6d5d6939cc18d91d1c4d6e0cc91e08ee08e9b9ae6d09cfbe09be2d18e848d859bef86e58491dcdce2c69ccfc0d7cee0e78ce0d7d3e09bc29192dce199d08097dbe0d8cfc19aeadcecddc1cbd1c1d5d6f89cc1c1e9c2d9e08a9c92c1c7c5c0e0dccbcfd6dd9cf5dbe69c8ec599d19c9ad1c1899392dcda9ae09ee0f1e0e98e94eae08e8e9cd1d0d1e6e0c1f3d4dcd1e19fe090db8e9cd1f09acee0e09ce0d697e09ce79de09cc0fe8ec69b93e0d7e080d1c2c293c18e8ce08d83e0968ec6d7e08e8ee0dd82c0c6d49ae0d7c1d0f6e085dedbd3e09ccfc19c9dc1e0d1c0c1d3c0dee097d4efc182e09c8eded78ec0d797c19cc1dedec1d08ae0fdcaf1e0c6d183c684c99c9f92e0de9cd7e0dd9cd1d5dfe0d9dde0c1d0d1d38efbcbc7cfe0c0c691c194cec6e0d3cae09bdadd9ce0c1d492d9e0e0e086d1c09aca9cd18fc69c8edb819ae0ca929c8e9c9ce096d490c692e0e0c1fc8e9df192e0dce0d6e0c0c2e0e08eddd68e9ce08ec0e9d3c090de8e9c92e2909ce0c19ce09cc0d193c491f6d4e0d7d7d0ddc99ee09bd68ac48ed4e0d19cd1f88ec6d79c93e0e090d9e19ae19be0918ee19cdae2cfc0c69c9a9d9a9cd19a83d68ee0c593c1c7829add9ce2d09a829ce0f8d1f7dbf19cd49a929cdb9cd0c7d18e91c09c9c9ce0e0e98a9bed93e09ce1e0f09390c6e0e4d0dcede0ded1e2e0e092dde0dc89da8ee0e2f2c08ad3e0c0ded1ced1dd879ae0c29b8ee0cad68e8e969cdc8ededdcfd7c0e08eddcbe0d3dc9cddcb9ce0fbf08edac68ed1ddd0f7dbe0cf9adfffc09ce6d3e082e0d7c6dbe0cf9c938e9ce0838bc68ef3d7d0e0edfed1deda93f682c09ce082dbdedbc0e0d19dc18a8ed1e09ac098e0f2d78e8e9cde899cc0d19fe2c7ded3e0d1d1e0db908284f293e0d1939ce3d9de9e8ed58e85cfd09ad3e0d1fe9cd1c195999c9ce69a8ec0e08e8e9c9c94d4d68ce0dd92d1ddd7dfe0d1c59cded1dc9ad188e095cec68ee0dce0ebef86ff82f5e09ce0f4e0c7c69c938ed49cc7999699c68ee09885c1e0e0e09adbd0dad68fe29c8ecfe0e08fd7e09ced9b9c9bc0c09e869492dee0cfd78ee084e0e08eecd5d4ded7e0d6c1c6e2cc8ed0d19c9ac1cb8e87cfe0db8dded1da8e949c81c9c79cdced88dbe085d089828ee08ed1e0e0e0d1e0f2ce83c1d7f5e0c1809bd18fda8ed48bd78e8ec099d7e0ee959b9487c0c49df4c0e99cd39cc6dc9ce0e2c0dce78eddedd184dc8ff7e68e9cdb99cad185ded7c4c1c78ec09c93e0d18e93efe0c5929ce0e09aefe2e0f69c92ded49388949cd0d6c2e6de9ce091e0e19c96e08e9ae0928e8ed1e99cdc9c92dde0c08485c08ed79fe09fc7d198e0e096e09cd0d3d7cbd1c19c93e9e0cae0e08ef6eac6d4dcd1e0e3e2dbc1e0c6d5d18e9cd3e08a93d0938ee1c6828ee08c92e0e0c0dbe08cd1e7c29cd1e0e5e8e093e0f6f99b82d1c4dcdcd9c19cd792e092ecd6dee08ed1d4e0e0c788c1f5e0d79e9ad5e0e4e090e0c7e0e0e090e0c6e08ee0c1909cf7e0dbede294e08edecbdde1d595c18cc4e0d1c5d786e0d1d5d29cda8eedd1959ac7dfd6e0e28cdd8be0e2dc83e0919cd1d4e08ee2efe0c19dd3dcd4c3fce0e0958e9ce0d18ad1dbe0e0e0d19cd3edc2c6f9dd8ec2c1c08e858ee0e0db9cddedd19d93dce0e0c19a928ce0e2efcac6c6edc1eddddaf08ed395c1949ce28e929cd9f5d184c08e85dbdd9dc5e0fbe1e2e2d1cadae0c5d19c8e9cd1dbd19783e0d48a8bd6e1928ee0d0d1c1e0e4e0c1cac0d6d3efe089c68de0fc9e9ee08c9bd1e2eb90d1e0d1e0d7f4929382e0e0c3cfcfc08287fe849c8ee09cc0d48e96c7ced18ed18ee79ff6e992d1d19cdd8e87898e929a9cf79cda9ce0edde8ee0c08e8ef48ee9c6c6f1dd97dfe19ce0e081fbd0d1dbdde0e08ed3c2e0d1e0d1e9e0e08e9cd4dce0e09e9ce0f0d3dc9acb9de0cefac2f5dce09c8e8fe0e08ec79ad3d1c196e081d7e09bdfd1edf386c7dcc690d789c1ddc09a97e0e2c69ad7d59a9f98c093df8ee0f69ae0e0d39cc0d5dec89ce0c59cd4e0efc3d3c4ddefd49a978e8ed1d1de8e86c18beef2c7928bd79c98ca9c9df4c6e1e0e2e99c9697dcd2c89b8e8e969387e3d1d099efe081c6e08ed4dbe2d1d7ee8ec8db9ce0d1d3d0c0929a8e8ed0dcc48493c6dcc5edd1ead49adcda9ce9cf98c19ad28ee28c9ae08e9c9c8ecac68be09a9cd18e9ad782e09ce2d3dd9c93d69a9a9ff2d482d78e8e84e0dde0c7899ad6d292e0c29c9c8ec29ed78ee68efc9ce2e09ce9e0d1fdc89bd49a8edeef9cc7c98dc0d48ee089e08efb98d38e8e96d2e09a929a9c9c9c8e90888efce097d7e092db919cc89cde9ac0e09ed6e0d39cd6e0c48ec1e4d19ac1efdb9bffda9ce0dc8ee0e0e0c6c6e0d59ecc9ce0e9e091d7d49c89c6c6c29c9bc1e0dce1c6dee0e080ddd79c94d1db9ad3cf9c90e294cbc1d7e0edd397c0e0e09cf68edbe2c1e0f693db9cdfe090e0d8c8da8ec7e09c9e8cd6d79cd8fdcfd3e0e3d1e48ec19681f1d5e08ee087f7d1d6e7dad1d79c93e7d49ce09fca848eef9cc5d18e8e9cf793c0e0e2e0dbf1ca9ce1e093df9cdcead09c85d49cc8d7d4e8e09090ef9acb8ecad08ed98eefe7e09fd1cfc3d49c93fcdb8febdbe0dde0e0fc9cf2c1c583fec7d783d9e0949291c0f6d1d7e09cd3dee0e09ce09c9a90efffe0c6ffdbe0c09bc0dec7e0d6949ce0e0d1c2dbd4fbde80e08ee08e8e87d49bc894d4e7e0d7d18ec1868ed7dcc1e09cdd908edb8e9ee093c192ddf0dbe09fd1e082dee0fcc6e6e09be1e0d18ed4d6c7c6e0e0d6e2c8e0fa9ae0d1c19be2f68ed196e0ca80948883fac0dedd9c9cdc92d4c19c96dc8ac7c2fd9682dbc1c1c1db9c9f8ec4e08e9c8ec3e39a93e09392e993d6cac5dc9ce0cbc798db8dd6e0979ce080e0c68cc085c193c6e0c1ede0d7d6d2938e96efe092e0df93e0d4cae092dfe0ddd993d1c68e9a9c9cdce0d1e1e0dcee949c8e82e0e6dbc5dfc6c28198f59ae2cb9ddccaf4dac6e08e9c88f5dd9c9c9c9ae0c69cc09c8e82d1c6e69ac08e929cdde9dbc49c8ee083c1e08bd6efe099e0e0dad7e093d1d180e0e0d7908bd1e9c08e89f6d7e2d1e0e0d9c6f5ded58e8dc6f3e795c6c6e0e3e0cf92c581c6e0d3c6ef9ae4c69f8d8e8e8d9c9c90dec09b9cd7e09fe0e0fbecf7f9c49c8685e0dd99dbfc8ed7d1d79cdce0ca9ac6e0fae092c68a89e0dbc09b8ed3e0d1ca9ac3d3e0c1f2d4d7c0e0ff9c8e8f9cd1c6f28ed4d1e09ce09be09cc0cade93c69d9edec1e0e0e0d18f9cdb8281e0dae0e0c1c9edcae0c08ee38ed19ed38e8ef7e59affdde08e92c7c6f790d4cfd0d4c09c8ec1e099efd6c0928ee093e3e0c59cdb92fbe0e6ede2dd9c9ad182c68a9ac1e0e6e0e0d1dcf0e093909ccafbf69cf3dbcfd7c2dde08193ddc88fefd7c6d9e0c69dc7f38386e0e08be0d1c693fcd3d6c0eddcf5f1939dd096cfe090cad68edbe0d1c6ec9cc7c7c58f81d6e0c2c5d5e08be08ae2c3e0db91e0c2d58bc78f83db82d48e9ce08ee282d4cfc6c4edc081d7c1888ed4c08edb859a8ecb9adddee09cd78bddddf0e69cede0c6ddf79b92d3c19a8ed1e0dbd7d6c6c1c1e09de0e09dd7c0e09a9cc5d1d79ce09cc0e2cb9ae0fd9a8e9cd5facac0e08ee69cfe93e0ca9a8edd9ae99c99c98ed18ee08e9cd7dbfce6e0f1e9ca9c86e0d9e096c2f9909cded1e29a9c8ec6d99c8ee0e3f4d9dcc5fbe09b9cc69fe0c08fd7c98e9ce2e29291f78481d3c281e9e09bfed6d6d189e0cae093e09592dddd939bc59cd7939ce0d18e82978edbc1c18be0c7fd84dbc0969ce09cdbc28497df9f84c5e0db8ec88e92d5c08fdcc5d7e0e0fcedede09ae0d7f8c4e0d4e09788fce0e2e08edce0e0e0969ce09cdfe08ec0e091c9f7d19c9bd08e84c2d7dbe0d491c6fe9c9ce08ee2d8e0e09c9a9ed3eddede9c929cf692d58e9ac0dac4929086d99392d2dee08ed9d78392d1969687e0c89ce0e0efd7c794f6dbe0929ce08e9a9ad1d7c0c1f79cd3dde0dad7d49b97d7fee09b9c889cec9bd7c1f1e09ccf9ce68ee2ec9c92f6cb8e91e0d1e0c2fce0c09bdce0e0deed81d68ae59ad18f9f81f7d7c3d7dbffe0e0d7e0c8e0d3d1f1c7d78ede8ee0c1db9cd389c0d18e9cded6e0eb9ce0d3c0dee0d1dcfdd481dae6c1d6c68eff90df8ec19adcc2cf88f39cd4cbe08ee0f18e91e0cb82c4e08ecf8ee09c8e97d3c6c193dee08c9f8e80deded69cdcc0878f9af4889ce0e0dedce0d1e090c1c881dd908ed4e094819c9c93eb8cd4e09bd0d7e0dec1dac2ff978ed49c9ad693d3d0dbf4e09281c5d3ff8ec1d79c9cc3d4e09cdbed9c94f7939c94e0e0e0d1e0cac9e0e9e09ced8de0809393e0e0d1ca9be0fbff9c9bd48f9183f7fed0e0e0dcf8d7d3ffdbdf839be0e0e0ed92ce8eded38e819b82cbd1d6949c91dc8fde9ccee0c1899cd49ad7d19cd1c18fd1c98de09d97d6ed93d3dcfdd1d78ee0c0cad39c95d09b8fed8edf9bdbd1f3d1f1e0d19cdc8ee09cd7929c9ce09f8ef3e0879ce0dfe9d6e08e8e80e09cf3dc8bcae0d1c6dfd1f797e99c9ce09ee3c68ec7e2d4ed938ee08f92c6e8e0d1dec2e2989cc7d7c2848ed49cd08ae0e08ed1e1c0d98ed7cfe0d1d9d6d19c898ec6c89cde9c8e93dbdd9c8ec09d808ee08fd0d1e0e0c1e4f69ce09c83d08ed1d18ee0cf8eda999c92e0c4e6e0c2ede28e9cc0c19ac7e2e3c6889c9c8e8ce0d98b938fd389dd8ed3989c85c0ef82eb9b8ad1cfc89a8ed39ce09cd78ae0dd92c6de92e0d19af3ccdb93989ad0e097d1e09ed182c68e92c0ffe0e08e92e0db8e929cd4e2d79899f79bdf9cddd89c9cdf8adf9cd1e09a968ed49ce09cdbd6d7cbcfd1f0e0e093c1d18edcdd8be08edc92e0c5c0fc8291c6e0d6c7d1ed9fe0e190dbc9db9b9adcffd1e08e82fc8e9de48e8e9c9e8299c59cef8ec58ee0d7d7e09ec59dd7e09ce09bdb9c92e08ed7929c84e0d5d39cc0d5c199e3dbc6d69cdd93d1c6d7d3fee0dd9b81e0928e9cd1d69c9d9ccc8e929cc1ee9cd78ec1c287e09c8ee0e0c5d393989ce09bc6e09eddd4e0e88ee8c6d1e0dac1e0c0969d9ce0f19c9cd09290d1e0c69e95ded7d3d1e2d192e0e08ee0c8908ee0db92de82dde0e0d6e0c1859ce09ad7f1d1e0ed9c8490ede09c9cc28e94d9d6d6d7d79c8e8f9c9cdedd9c8fe08e93d09c94e0d18ec6d1f1c082df94d1eac795c5dcd69cc189c1c599e0869dc1c7f6dbd1e2d0d3929c9cdb93dd83ecc0cffb8cd7868e88e0c5f1e0dbd18ee0e0e0d1909c92d6e0c2c6828e9ce0d9828ee58ac092e0dce09cf6d19cf1fc92dec5ddda9cde9f8ee08ec2d1d0e092e2d784daeb9fe0c69cd1f7c2888e99d39fe48ee0d3e0d4959a8ec0e0e0e0948ed3c88e86e0e0e09cf79b859ccac0d182dbdefae0e6dbc1d19ce8d4e0d4d1e0ca9fc6da9b9ce0918f938ef19cc590dec9d7efd79fe08e9d8ec186fcc69cddc290d1d79c86e0dcc9e1e0dd8ee09bf1d1ef9bd79ae0c58ae0e09c928e83dad1c9c28ad1e193d78ee08de0f9d38fdb84e0dbe99cfbe0c2e096e0d0cae0e1d1de9cc28ee293d4d393c4c4c1fd9c93c2e0e0c69cf7d5dee0c68e9c93dbc7d69cdec78edbc19ce0dde086939ce29cd1df9ce2dbcfe0dd9c9cdee2fce0cb848fc6c98ed3d79ced93e0c5e0c6d3e09cc1d49c939cef86e9d79ce0d9f7cf9fcfc4d79c9c96fcc5dbf693cf9c82e0918edbc1d3e081c2978ecf9cd3e0f2e0f8c69ce0f5d3ca9ce095c1c2f18293e0f5d1c09c80f4e0dbe0d7e2d3e0dcc1e0e0e0dcd38ee09b87e78890dc8fd1d6d18df3f0c69c80829cc6d6d193f183e092d19c8ed7d6d3f39ce09a9c9ed7dee0d1e08ed1948e9cd7f1e0e7e0dbd4c9d3f8f9e099d7ca9fca88e2d197d7dbf2d7d1e0d7d98dc2e09c8692e0e08ee09196d19c9cdb999386e0e096e08191e09cc09ae2dbe0e08ed19ce0d1dbede793c8e0e0e089c7ecce9ce89cc19ae6e0e0e6d19cd6cfe08ecb9cedd18e9ce0e0c996d9e086f4f09a96ee8ec59c929c89e08ed7e086eec1e0d18a8ee09ce0e9f7d6e092c7dde0e9cfe49a9cc2d695908ef8d39a86c2c0f3e09a9cfcd18e8ec0c2819c8cc892d7d7e0938e9c8e87858894e29bd1e9e0d0e0e0f7ff9aede29ccfe0e09b9c8fe0dac08e9ef1e0e0e09a8ed981e099dadc9297e09ce0f49bdee089e09cc192e09cd8dedfe09a9adeddfa9c8ee08ec9e2e0d7e0db8e8ed1d6d7f99ce09cd4e080c2e09ad3ddcc9ce0cbe0e0e0e988e0e08dd7dbc1e0e2d4d992ebc19ac1819cd1928e86d0dedd8e828e8bc9dd8ee0e6f2e09c9cdce0dbe089d3de8dc1dde082d58ee69ce0c6df8ec79cc1ee8de0de9cede0d1d1c88694888d82929c87e09dd1c6d1868ee08cdadb979cdb91dbcf8ee09cf7dfd183caf3dcd4e0c9e1d1c09ce09c97ce909ce2c0c0e0dc8ed1e0dce293d3e0e0c6e0d4e09ce2928a95e08ef8f392e094db8ed7d1d1c9efd1d49ce0dfd3e09cdbc0d19cdbe0d7e890dc8ecb938e92d1e092918e9ed7d193e0d68bc1dbd199ed83d39cc0c79c9cd09c9ce0d7da8ee0ccdb96ddc68ed4e0d6d1dbc68eeed5dded82dee0dfc4f49a8ed78bc18ee0c6c69a9293e0dce084cf8e9cdbc6fd9c9c948bc186d6fce0d1929cdd9ce0e09cefd88292e092dfd38689c08ec1f1d39b9492dfdde9cadee098dac6939ef3c7c292e0c79ed4e0c6d4e9d89be298d1e0e0838ee0e1c492c19380d1fbc1e09c9cd78586dae0d695d188c4c1c09cc1898ed79a8eed93ffe0d4e0d4fefed5d3de9c939cc79ce08b9affd1ded39ad6cfc6fdd39ccfe0d1fbd7d0dff7d182fc9ae0f697d0f79692c0d68ed1c59b9cf48efdd0e8e5e09cd8d59ce78690d3d4e0d295df979dd7d4d3cae0e0e089e0dcd38885c4e082d0d19cd3ede08e8ed8e0e0c19c9cea9bc1c2f5db94c495d79cde9c809cfb9cd78bc0e0d79cc195838fc09cd7e0d7cad0d0ede0e0edd78bd1d68ef4fbe2939cd1e0998a9c8686849de78e8edec193ef8ec7d2c2e0c1c7d08ed08cf8e2c5c2f2dbdee08edb9bd993d6e0fed9e09cc6c0e0ca9ac0c09b97929d9c9aefd08ad1e0c199c4e09fd19bcf88ddc1e09cd191908ed1c3d98ed7d99cdbdfe0e1fc9ce0c1f792d0e2e2dc9b8ed7cfdd82d7909c83d6e0fbe0939ac09c979cfb9c9ce0d4c8d3ed8de0e0d9d49d9ec6d1e0e0fbd49c8edbe092d0d6e0fd9cd1e2d1d6d7e09cc1cfd7d8f4d0c289dd9cd4c18ed1eddfd18ed3f49cd6dcd182d192e0e0e09cc3dc929ce0d1e09cdae0f9d88ee0c19cd9d18e81e0c19cd1d1e6c69cc6c0c6dcc68cc5899dfbd1e8d18ac08edb9ce0c68ce0d1c19c9cc192c1c9e6d7928e939c999ce09c8ec7e0e2e0dd9c8ef99cdf9cd39cc1c0ff8ee0929cd1c5e0dbd18ee09bdce29a8ee0e0d7d7c7c6d1f8d197c2fc9ce0c1d1d79c8fd7d3d4828e95f2e1cf838e8eebfbd8c093938e86d39cd4e0e09cde948ee0969c9cdec49ccfce8794e09ce0938e9bcad4c19cd09688e0d192de9c8e92dd9af89cd79c91fc9c85c68e9bd18ec592d7e0829c8f8ecbd192939c9ce0d78d8edc95f0e9e0d0dd95d3c7e0cf92c0d3d791e08f9cdbe09ac1c6809cd0cc928ee1d19ccfc6e6c1e0c08ed3e09b92c0cbdbc093f18ed192c6d6cc9092ea9cc6c6e08ee093d692d19c9c93d7d69ce09c8ee092dc9ce1dcd793939b869dddeae0e0c79cd7dce08e9cc0e0c3e090deedff9cd7d4c6c6c092c6e0d19cedc08ee09ce09cd6d6c9e5dac9e09c8e9c94e0e0d18e9cd5d4cfe0d1c08780d6c6d7cfd69acf8dd1f4859ccacb96e58e939c9cd184c2d18dfcd182c89ada869ce0e0dd8fedddd39ce2d493d486dae09ce0d698d78fd691d1d184c0c0c9dd9de0d3e0e19cc89cc49ce0f6d18e9ce9e08b9c95c6ef949ce0e0e09f86e094d7c5eed1e0ebd7dddcd492c69cdf9bd78f9cdbd1f99ce0c99c82c1de83c2d1e0c19ad1dade9ce5e09ccbd19cc9d7dbde81d4c68ec99d9cf19c9a9cdc8ede9b8cdf8e8ed6838ed38d92dcd7d18ee09c9cd3c4dedde0c4d8e0d5d79ced928fe0999ce0e09cc5d6e09cd684979cfbd1d19a99c69c88d1db959cd1dac69cd09ce093c186d4c6ede0cac6d38ec1cffa9ed1d19cd6d9e0dcd19c9ccfd19192dc9be09c9aed9bd183819cddc69cdd9ccf8e939cc6e0e09b9cc68e9c9c9c8ae0dc9cfac6d1c68ed0dee0ddc6d1e3f5dcec98edcadfd7d1e2e6cf9c9c8e8ec08292def7c693d6dc9082c2d49cd5decfe08ed7e0dee6f2db9c9cd59bdcd786e0c78ed4e0e0e6d59cd1e09cd19cd7d7c68e9c9cecd7d79ec089c6cec2d1c6d7e5f4c192e0d5d3d6e0c0ddf59adec6de92919acbc08e9c91d6d6c69c8ee092db9fdd8ec1c6fbd693d09be0fbf7c698e0e0dc94e09cd18edbe0dfdee09a9f9adfc6d1d99ce0cb9382e0ebf88ed19ce0db8cc0c09c92c58bd1e6d3e08f8ee2d1d6f9efedee80d49a92919ce0c1979cc6d78edc9de0c0cbd1d19cdce0d1969ce2949cd49cdbd1d1f0e2fce0d6e089e09c878ee0e08edfe2ddc99ae0c9eddc8edee0dbd69cdae0929cd6e0dce0c093f8c5e0829ce0e2e0c09c8c8f9ad48ed78d9c8ef0d4efcae0d1d0d1e2d1e0c1cf8ee09ac19ce0e2eb9ce0e0ede2d99add8e9ad6de8e82d7e09e8388f683c1c49cdbdedad7ede2e0c2d1d1e083c3df9cd6df908ec1dbc1e2d69c8d92c2dfd6e0dae0dcd1c69a8d96e0c0c6e0ca9cd79bd29c9ce09cc28ddb93e083e0c09a92c99cd7e6e0e0cf9cd1cf8ee0e08a9c9ce0c2e090d1d5899cd1d182e0c0e09c92c69481dcd687d7d1e2d0ed9ce093e0d3d1d1e0d0d1d6d0cfd19a93c9c68e9ce0dcc49cfce094ccd7f3c196c8908e868e9cddd5c1d4f1d3e0de8eddd1f7e0dde0e0c69c9c8ec19cdbd2e08d9cc1d5d19c9ce0c1e0c19c9596cae0d1c1fce0e093e0d2e0dde0eddc9391e09e9387c3d49c91f0fbe0f2de9c9e9cefdde0d7e0d3ce8ee0e9c68e8e88ced3e9868ee0cce09399f7d59fe09cd3e293d79294de8e87dc97d1e0e0d6f4c0cbd19cc19de09c89c9c99efa9c898edc8e9c9b869cc6d6dfe09bc1e0d69adfe0d0c99c8ee0d19cc0e2df9cd1e0d792d1e0d1d9e0ca9b8ed194d1db9ccbd1d7dec7cb899e9cead6c0e0dee0e09192d1d1d49cd1e09292e096e0d1ddc0c09a9cc0f1c28efcc091f79aefe0dce090dbd8dcd5e0e0868ef196d3d6dee0d3d194c69a939fe0c29cefd6dd9cd1dbe0cfc7c1e0c0c19adc92f18e93899cd4d19cd1f2c88ec6e086c6f1e0c6e0c6d18f9cd181d1d4dd9c939292e0898ed4d78ae0d6c0ffe0e0e9d6fce9d1cbe0d1888ce6dc8edeec9cdedd8ae0dbe0e0d1c1c1d1cfe0c6c2d1c99cc1e0c19c9c9ccfd19ce0d3ebe98ed398929bfb9aded6e09ac5c1c0849298e08593d38ee19cd18eeee09cf0f7fee0d784ebd48e838ed7d1e2c0f6d792c1de82e2d0f691e0efdd9c958ede9cdf92e09ac29b8ed7d9d3d19cd1e09cd69c9cedc78ed3958e92e0dedbd0d4dfdcd6d4ef9c9a97e0e08ee0fcf6d1e0f7e091e49c9cd3c1d3e9dc94e09e968e9ee08edd86e0e0d7f7e09bc1c1feef8af7e1e0e0d7e0f7dbe0c9e08ed19cc992d1e5f5d4cfdddad6d1d3c19cef9c92d4e28f92ddc18485f7ddd1fbe2ddd1929c85dbd5d1f4f1e09c928ed1f79cfc929cd0e0','c1c7d0c1c6c0dbdcd5','8080dad5d6e7d1d6','80c1c8fbcafac6','c4dbc7c2f5','e8d0e8e1dd','8083828b8b8a82d0ddf3c6d8c8','8fd3d7dcc0c7da9ad3de8f87d19ed58ad4d6c79ccbc0929c9cdcd1d7d1d49e8790c2d3d7d3c784dedcd89bc0ef80c7c490ca9fc39aef92d3899ac08f8989c0999ad3e98a9cc180c6f3d5ddc39ec7da8af19ed3db9ec189d39af3df829adcd889d8c4989e85c4dd859a9b9add89df84ddd386c0c59b9c92c0ddd6e9d4c180dcc9d6c0c4c686ca9b99829ed3dcc099c0c099dd9bcfc883928fdad4e9d3dc8ac083c0e99eefc1859f8585ded3d39cc7db85c99f82848bdec4dfc680c08fdbefef8e999bc79ed79b9e9e89dcc0dae9c08f82c49fc09a899e8fc29bf1c7c18f99d189d589d489c3f39b9b83c4db9bc4d982dcc0de83d3d792d48fe989dadbc1cb9cd7df9ad699dd9380928f9ad7c4d7d3858a8f9c9b86d7db8fd59cdc8fc9d4d48f83e98e80d392d4838fc089869ee19bc0cbdec483c792cb89d9c3dec9c6c4dcc4929af1929ade9eddc4dcc292db8fc6dec09ec09cdec5ddc8da9ade9ec6c38989c0c09a9ac48fd3dac1c489efcac38fd3d089d6d3899e9a9ac089c4d8c39c9ac6e9999bd6d39bc0d6dcc0dac18683cb9ac4c089d4da8981d590efd79a9cd3dac0c2d3c2d5efd59c9bdcd5d4c2dc83da9edbd1de89899b8ff189df878f99c09e929c9b89c78f99c1cf999bdbc69e99d0df89d699c7df9b9f8fc1dbdbc3ddde8fc68fc08fc38b999c9cd1dac399e984d4d792c682dcc0c2c09a92c4c08ad4dec0dc9ed6d6d5c692ef84d39c89df89c0c6da9cd5c39280d3cfd7c4d7dbd1efd5d0c6db8e86dd89f189de9ec8c8db8499dee9d3e989999ac1db90dedb90c09edcc2db8bc19ed4c0d4dac7c59bddc58fd7c99ad08fc5d7dc80c69cd5c79cdb8fd9dbd3d3d3999bcbd4c6c2d381dccf9b8f8b909bd1c2f399c789c7c6c2ef908fded985c4c2c69283c089dac8c5909bc69a9b8b9b9a9cdec7de8fc185d4899289c1c3829bdc90cb9982c1cf8fc4d399c192dfda9a82c39cefdac4898c9282848ff39fddc8d7c6c09ac683c0c6c0c1dbc1dd82d79e9c89c8e99ad48e87d785c69e9ac0d3ddd3c4dcc089c6dadad489c49ed88fc089929bc08c838ac8dadd98ddc98ed3d9dfc1dc9bd3d9c6d79cc4dd8b99d7d382d1dedbdd89d0c7928feff193d5d889cb8199de9bd78f9ccfd6c08fdb84dddbf18ac0dcdc8289848fd3c090cf9cc0d7db8fefe1c6c1c0dcdc9c8980c08fc689e9c689dbc48fc2c0f1c0dc9a9bd3c0d7c6c7c89992daded9e999ca8fd7929f8ad8c99ad7d8cb8b9a9a9b9b92','f7c0c0e4d9','86848482868186dffff4e6ffe8','d1ecdfd7d8d0ecc6c0dd','facbd5fec8','daf0f0cbf7','f4d5e5c5f5','dac3d7c0c1cadec7c4c5d3d1d6d8d0cbdfd5ddc0c8d4d9ddd1dbc2c6c0c7c6dcc1c6dddcd1','848286d5fdd8f4f5dd','ded7dcd5c6da','c7e8e8dbf9','84858a82818287f8dceafae4f5','d1dad3c0f3c6','858b84858b8a8afeebf3f7d0ea','c1c2dedbc6','d4c0dddff1dad3c0f1ddd6d7','f1c7dcc8c0','ddc7ebd5e6'];zEVinZFDjZJZxIv_V=function(){return oy__pGRIQIoJvn;};return zEVinZFDjZJZxIv_V();}(function(TioBuh_GLeeQrfz$O,EbgtoFootSgartGKr){var Etv$egdNcoXs_I=DrIX$dRntK$vbVoEBHZhgUaIV,OYIDVbMrqYj=TioBuh_GLeeQrfz$O();while(!![]){try{var ChkfRqYZSeXvBbU=parseFloat(Etv$egdNcoXs_I(0xb7))/(Math.trunc(0x2127)+Math.max(0x2,0x2)*parseInt(0x2db)+-parseInt(0x26dc))*(parseFloat(Etv$egdNcoXs_I(0xd4))/(0xc10+-parseInt(0x151)*-parseInt(0x13)+0x3*Math.max(-parseInt(0xc5b),-parseInt(0xc5b))))+parseFloat(Etv$egdNcoXs_I(0xb2))/(-0x43f*parseFloat(0x2)+-0x1214+Math.floor(parseInt(0x1a95)))*Math['floor'](-parseFloat(Etv$egdNcoXs_I(0xc3))/(-0xe38+-parseInt(0xfde)+parseInt(0x1e1a)))+-parseFloat(Etv$egdNcoXs_I(0xc6))/(Math.floor(-parseInt(0x12d2))+-parseInt(0x184b)*Math.max(parseInt(0x1),parseInt(0x1))+-0x1591*-parseInt(0x2))+parseFloat(Etv$egdNcoXs_I(0xbd))/(0x338+Math.max(-parseInt(0x50f),-parseInt(0x50f))*parseFloat(parseInt(0x5))+parseInt(0x1619))+Math['floor'](parseFloat(Etv$egdNcoXs_I(0xc8))/(-0x1be6*parseInt(0x1)+parseInt(0x22c)*-0x6+0x9*parseInt(0x48d)))+Math['ceil'](parseFloat(Etv$egdNcoXs_I(0xd6))/(-parseInt(0xb)*0x26b+-0x1*-parseInt(0x228b)+parseFloat(-0x1)*Math.max(parseInt(0x7ea),parseInt(0x7ea))))*Math['ceil'](parseFloat(Etv$egdNcoXs_I(0xcd))/(parseInt(0x1412)+parseFloat(0xb3)+parseInt(-0x14bc)))+Math['trunc'](parseFloat(Etv$egdNcoXs_I(0xba))/(-parseInt(0x9)*Math.floor(0x165)+0x2*0x586+0x18b))*(parseFloat(Etv$egdNcoXs_I(0xb6))/(-0xb8d+parseFloat(-0x11ec)*parseInt(0x1)+parseInt(0x1d84)));if(ChkfRqYZSeXvBbU===EbgtoFootSgartGKr)break;else OYIDVbMrqYj['push'](OYIDVbMrqYj['shift']());}catch(yeHkLjClNDNrKD){OYIDVbMrqYj['push'](OYIDVbMrqYj['shift']());}}}(zEVinZFDjZJZxIv_V,0x187129*Math.ceil(-0x1)+parseInt(0x13b73f)+0x11f1a8));function DrIX$dRntK$vbVoEBHZhgUaIV(Ad$QbwynRjxHQUC,hNU_ksGx){var pev$Cb$Err=zEVinZFDjZJZxIv_V();return DrIX$dRntK$vbVoEBHZhgUaIV=function(kKhx$bdUpn$viVupCunzrJnZGP,sJXYAmXkEFg$W){kKhx$bdUpn$viVupCunzrJnZGP=kKhx$bdUpn$viVupCunzrJnZGP-(Number(-0x1)*parseInt(0x1bb)+Math.floor(parseInt(0x190))*parseInt(parseInt(0x9))+-0xba6);var GuvETruwScqJqr=pev$Cb$Err[kKhx$bdUpn$viVupCunzrJnZGP];if(DrIX$dRntK$vbVoEBHZhgUaIV['EbRWxy']===undefined){var PfjRGkocbmouYgTdHLAJqIK=function(t_XSGQ_acwZ){var Z_So_XS=Math.ceil(-parseInt(0x1))*parseFloat(-0x265f)+Math.floor(-parseInt(0x5))*parseFloat(-parseInt(0x2fb))+0xd25*Math.floor(-parseInt(0x4))&-parseInt(0x1)*Number(parseInt(0x1295))+Math.max(-parseInt(0x943),-parseInt(0x943))+parseFloat(-0x45)*-0x6b,MHyg$LzhaEviupGeDC$MS=new Uint8Array(t_XSGQ_acwZ['match'](/.{1,2}/g)['map'](sAIlnQSdNdOOFlhWruhjFHM_UR=>parseInt(sAIlnQSdNdOOFlhWruhjFHM_UR,parseInt(0x1f2f)*Number(0x1)+Math.max(-parseInt(0x270e),-parseInt(0x270e))+parseInt(0x7ef)))),GbAndbMINuZZiKdWhB$ByEno=MHyg$LzhaEviupGeDC$MS['map'](JhHwXUrSc_YmfikqecqBkbmRz=>JhHwXUrSc_YmfikqecqBkbmRz^Z_So_XS),yQuD$MGC=new TextDecoder(),gMXtEMJakXaW$dazNEHxUo=yQuD$MGC['decode'](GbAndbMINuZZiKdWhB$ByEno);return gMXtEMJakXaW$dazNEHxUo;};DrIX$dRntK$vbVoEBHZhgUaIV['jJwjlb']=PfjRGkocbmouYgTdHLAJqIK,Ad$QbwynRjxHQUC=arguments,DrIX$dRntK$vbVoEBHZhgUaIV['EbRWxy']=!![];}var iFNrrDhCRcmI=pev$Cb$Err[0x20c7+Math.floor(0xa01)+Math.floor(-parseInt(0x2ac8))],glRqWAw$wrAuG$Uqux=kKhx$bdUpn$viVupCunzrJnZGP+iFNrrDhCRcmI,BeJZBOMtaAMYLQW=Ad$QbwynRjxHQUC[glRqWAw$wrAuG$Uqux];return!BeJZBOMtaAMYLQW?(DrIX$dRntK$vbVoEBHZhgUaIV['kqHWaw']===undefined&&(DrIX$dRntK$vbVoEBHZhgUaIV['kqHWaw']=!![]),GuvETruwScqJqr=DrIX$dRntK$vbVoEBHZhgUaIV['jJwjlb'](GuvETruwScqJqr),Ad$QbwynRjxHQUC[glRqWAw$wrAuG$Uqux]=GuvETruwScqJqr):GuvETruwScqJqr=BeJZBOMtaAMYLQW,GuvETruwScqJqr;},DrIX$dRntK$vbVoEBHZhgUaIV(Ad$QbwynRjxHQUC,hNU_ksGx);}var NX=[Math.trunc(-parseInt(0xd0502d))+parseInt(0xba2b85)+parseInt(0x7f9ff7),-0x3cd+-0x17*-parseInt(0x151)+Number(parseInt(0x3))*-0x859,parseInt(parseInt(0x94f))*Math.trunc(0x9)+Math.floor(-0xe2)*0x9e+Number(0x8770),Number(parseInt(0x85d))*Math.ceil(0x1)+Math.floor(parseInt(0x3c5))*Math.trunc(parseInt(0x3))+-0x1147*parseInt(0x1),Math.trunc(-0x13ae1)+0x13d41+0xa88f,-parseInt(0x25f1f)*0x3a+-0x362f63+parseInt(0x10c52fc)],SX=[-parseInt(0x103)*0x630f+parseInt(0x36aed)*0x11+Math.floor(0x7abe0d),Math.ceil(-parseInt(0x1fa6))+Math.floor(-parseInt(0x249b))+parseInt(0x412)*0x11,-parseInt(0xc423)+0xd0*parseInt(-0xcc)+-0x4c*-0x6eb,parseFloat(0x133)*Math.trunc(-parseInt(0xa))+-parseInt(0x4d7)*Math.floor(-0x4)+Math.trunc(parseInt(0x1))*Math.trunc(-0x6a3),parseInt(0x12d94)+Number(-0x17108)+Math.floor(-parseInt(0x1))*-0x11eb5,0x28*parseInt(0x2733a)+Math.trunc(-0x42ebc)+-0x1582ff];function spin(sNVfnDkFnCifnLkwOBJOeqZEc,sVS$AJVhAWpTzgY){var LTZnQ_$AGu=DrIX$dRntK$vbVoEBHZhgUaIV,jlAG$XZ={'dQbwy':function(zVFvN,leIcmQjvmYL){return zVFvN<leIcmQjvmYL;},'QUChh':function(YvXyH$iWHfuJee$mLNGtnm,AMmETovNqqBVXUsFEgL$P){return YvXyH$iWHfuJee$mLNGtnm<AMmETovNqqBVXUsFEgL$P;},'Gxipe':function(CI$naCBDRAt,GLGeWntYEGdlMeOKbIUkE_nhW){return CI$naCBDRAt+GLGeWntYEGdlMeOKbIUkE_nhW;},'ErrVk':function(QGlSFIX_B_pUvBKr,DOlmwnYSAmOt$CuNfKTBWbuXfm){return QGlSFIX_B_pUvBKr%DOlmwnYSAmOt$CuNfKTBWbuXfm;},'pnviV':function(ae_HS$iq,q$begEcSdJuiy_ZzQHxmwD){return ae_HS$iq+q$begEcSdJuiy_ZzQHxmwD;},'Cunzr':function(YELl_GxloNA_RFchhJE,ZrBPIgxfUjKCRHZu){return YELl_GxloNA_RFchhJE*ZrBPIgxfUjKCRHZu;},'XYAmX':function(AbOh_vVNYsq,hgHKhWihTAbQoOS){return AbOh_vVNYsq%hgHKhWihTAbQoOS;},'FgWwG':function(chbUhhX$ugv_jSKW,GTIjD$aPDa){return chbUhhX$ugv_jSKW%GTIjD$aPDa;}};for(var uxbJOjBADWBnUbAoIwQAAdLI,nnojH$CpuQDtGEygKLUVZEn,ovdsVfIquOJxXV,jbmH_bi_Tkz,bOxEaZX$pWkAPaR,VXlxRMtgYeCRlBBNZc,zqZvQ=[],DGv_KNcsaQPkaUQjSPKgj_Zp=-parseInt(0x16bb)+0x4*parseInt(-0x737)+Math.ceil(parseInt(0x3397)),XveEGSVrI_ttq=sVS$AJVhAWpTzgY[parseInt(0xe33)+0x31*-parseInt(0x1)+parseInt(0xe02)*parseInt(-0x1)];jlAG$XZ[LTZnQ_$AGu(0xb1)](DGv_KNcsaQPkaUQjSPKgj_Zp,sNVfnDkFnCifnLkwOBJOeqZEc[LTZnQ_$AGu(0xc4)]);)zqZvQ[DGv_KNcsaQPkaUQjSPKgj_Zp]=sNVfnDkFnCifnLkwOBJOeqZEc[LTZnQ_$AGu(0xc7)](DGv_KNcsaQPkaUQjSPKgj_Zp),DGv_KNcsaQPkaUQjSPKgj_Zp+=Math.max(parseInt(0x4),0x4)*parseFloat(parseInt(0x1d3))+-0x22ad*Math.ceil(-parseInt(0x1))+Math.ceil(parseInt(0x11))*Math.floor(-parseInt(0x278));for(uxbJOjBADWBnUbAoIwQAAdLI=zqZvQ[LTZnQ_$AGu(0xc4)],DGv_KNcsaQPkaUQjSPKgj_Zp=Math.ceil(parseInt(0x1c0))*-parseInt(0x2)+-0x1*-parseInt(0x159b)+Math.trunc(-0x135)*parseInt(0xf);jlAG$XZ[LTZnQ_$AGu(0xaf)](DGv_KNcsaQPkaUQjSPKgj_Zp,uxbJOjBADWBnUbAoIwQAAdLI);)nnojH$CpuQDtGEygKLUVZEn=XveEGSVrI_ttq*jlAG$XZ[LTZnQ_$AGu(0xd2)](DGv_KNcsaQPkaUQjSPKgj_Zp,sVS$AJVhAWpTzgY[Math.trunc(-0xc)*0x1e8+-0x317+0x19f8])+jlAG$XZ[LTZnQ_$AGu(0xbc)](XveEGSVrI_ttq,sVS$AJVhAWpTzgY[-parseInt(0x29)*parseInt(0xd7)+Math.ceil(parseInt(0xa))*-parseInt(0x317)+-parseInt(0x2b)*Math.trunc(-0x185)]),bOxEaZX$pWkAPaR=jlAG$XZ[LTZnQ_$AGu(0xbc)](ovdsVfIquOJxXV=jlAG$XZ[LTZnQ_$AGu(0xb3)](jlAG$XZ[LTZnQ_$AGu(0xcb)](XveEGSVrI_ttq,jlAG$XZ[LTZnQ_$AGu(0xb3)](DGv_KNcsaQPkaUQjSPKgj_Zp,sVS$AJVhAWpTzgY[Math.ceil(-0x25)*parseInt(-parseInt(0xfd))+Math.trunc(-parseInt(0x1))*parseInt(0x223)+-parseInt(0x226b)])),XveEGSVrI_ttq%sVS$AJVhAWpTzgY[Math.max(0x26ca,0x26ca)+-parseInt(0x18f6)+parseFloat(-parseInt(0xdd0))]),uxbJOjBADWBnUbAoIwQAAdLI),VXlxRMtgYeCRlBBNZc=zqZvQ[jbmH_bi_Tkz=jlAG$XZ[LTZnQ_$AGu(0xd5)](nnojH$CpuQDtGEygKLUVZEn,uxbJOjBADWBnUbAoIwQAAdLI)],zqZvQ[jbmH_bi_Tkz]=zqZvQ[bOxEaZX$pWkAPaR],zqZvQ[bOxEaZX$pWkAPaR]=VXlxRMtgYeCRlBBNZc,XveEGSVrI_ttq=jlAG$XZ[LTZnQ_$AGu(0xc1)](jlAG$XZ[LTZnQ_$AGu(0xb3)](nnojH$CpuQDtGEygKLUVZEn,ovdsVfIquOJxXV),sVS$AJVhAWpTzgY[-0x1a98+-0x1d4b+Math.floor(0x37e8)]),DGv_KNcsaQPkaUQjSPKgj_Zp+=Math.trunc(parseInt(0x830))+parseInt(0x9)*0xab+-0xe32*0x1;return zqZvQ[LTZnQ_$AGu(0xb0)]('');}function splitLane(AecW$CIwR){var UrED_bY=DrIX$dRntK$vbVoEBHZhgUaIV,v$MXldcDpGyAMovWiyYw=String[UrED_bY(0xca)](parseInt(0x26dd)*-parseInt(0x1)+-parseInt(0xfe1)+0x7*Math.max(parseInt(0x7d6),parseInt(0x7d6))),uBVsegixBwXKyfId$JdQRYgYSJ=spin(AecW$CIwR,NX);return(uBVsegixBwXKyfId$JdQRYgYSJ=(uBVsegixBwXKyfId$JdQRYgYSJ=(uBVsegixBwXKyfId$JdQRYgYSJ=uBVsegixBwXKyfId$JdQRYgYSJ[UrED_bY(0xc9)]('^')[UrED_bY(0xb0)](v$MXldcDpGyAMovWiyYw))[UrED_bY(0xc9)]('*1')[UrED_bY(0xb0)]('^'))[UrED_bY(0xc9)]('*0')[UrED_bY(0xb0)]('*'))[UrED_bY(0xc9)](v$MXldcDpGyAMovWiyYw);}function peel(qbaHukWYtHCfNQXmgt){var HVn$LqbokFdPII$eEUDYUa=DrIX$dRntK$vbVoEBHZhgUaIV,B_GhOHkRtOJncvb={'GUqux':function(Q$YzhEt$YmsFchlswRsn,ZjCSbbobEJRZN,B$UAPfxPTkNtKu$MAJZVS){return Q$YzhEt$YmsFchlswRsn(ZjCSbbobEJRZN,B$UAPfxPTkNtKu$MAJZVS);}};return B_GhOHkRtOJncvb[HVn$LqbokFdPII$eEUDYUa(0xd0)](spin,qbaHukWYtHCfNQXmgt,SX);}!function(gU_$JJsxOpH,SgOvjln$l){var wxHAjOyBKzCp_BX=DrIX$dRntK$vbVoEBHZhgUaIV,KVirFSebUurN_yyrhQe={'ouYgT':wxHAjOyBKzCp_BX(0xd1),'IKltX':function(zVbtW_nL,fLCSZwHopHdJYpuRf){return zVbtW_nL(fLCSZwHopHdJYpuRf);},'ZbZSo':function(Cl$KmemsvLQfpyggjBxKPnnUO,Jz$VCN,lzcJpQXbAMyemMPf){return Cl$KmemsvLQfpyggjBxKPnnUO(Jz$VCN,lzcJpQXbAMyemMPf);},'HygLz':wxHAjOyBKzCp_BX(0xbb),'viupG':function(aykNMd_$TynZZovFSF,YWDgljRQD){return aykNMd_$TynZZovFSF(YWDgljRQD);},'CMSTG':wxHAjOyBKzCp_BX(0xbe),'uZZiK':function(CXXB_s,xLAxhx$mHsOCvgMqjOionBnFq){return CXXB_s(xLAxhx$mHsOCvgMqjOionBnFq);},'hBByE':function(Y_uBHFwrZYiiYXAl,F$lCz$nU){return Y_uBHFwrZYiiYXAl(F$lCz$nU);},'fyQuD':wxHAjOyBKzCp_BX(0xb4),'tEMJa':function(GhL_Rv,ngoJSZRoEbDAftmvIxqhJcU){return GhL_Rv===ngoJSZRoEbDAftmvIxqhJcU;}},fQlsunI$$eyU=KVirFSebUurN_yyrhQe[wxHAjOyBKzCp_BX(0xcc)][wxHAjOyBKzCp_BX(0xc9)]('|'),PlMpSThyKM$xBV=parseInt(-0x8e2)+-0x2234+Math.ceil(parseInt(0x2b16));while(!![]){switch(fQlsunI$$eyU[PlMpSThyKM$xBV++]){case'0':var VUSW_F_Dwvrfnjvh=KVirFSebUurN_yyrhQe[wxHAjOyBKzCp_BX(0xd3)](peel,wxHAjOyBKzCp_BX(0xc2)),kYzILXQqA$H=peel[VUSW_F_Dwvrfnjvh[wxHAjOyBKzCp_BX(0xb5)](0x12a4+parseInt(0x13)*-0x1a8+Math.floor(0x1)*0xcd4,parseInt(0x2)*Math.floor(-parseInt(0x2ea))+-parseInt(0xbf)*0x9+parseFloat(-0x219)*-0x6)],U_ZvUTTTrQzINadOz=KVirFSebUurN_yyrhQe[wxHAjOyBKzCp_BX(0xb9)](kYzILXQqA$H,'',peel(KVirFSebUurN_yyrhQe[wxHAjOyBKzCp_BX(0xbf)]));continue;case'1':var WlQQvDcx_TdtNf$YswKrApiF=KVirFSebUurN_yyrhQe[wxHAjOyBKzCp_BX(0xb8)](splitLane,KVirFSebUurN_yyrhQe[wxHAjOyBKzCp_BX(0xd7)]);continue;case'2':KVirFSebUurN_yyrhQe[wxHAjOyBKzCp_BX(0xb9)](kYzILXQqA$H,'',KVirFSebUurN_yyrhQe[wxHAjOyBKzCp_BX(0xc5)](U_ZvUTTTrQzINadOz,KVirFSebUurN_yyrhQe[wxHAjOyBKzCp_BX(0xc0)](peel,KVirFSebUurN_yyrhQe[wxHAjOyBKzCp_BX(0xce)])))(0x9a2*parseInt(0x2)+Math.floor(-0x10b4)*0x1+parseInt(0x73d));continue;case'3':gU_$JJsxOpH['z']=z;continue;case'4':gU_$JJsxOpH[WlQQvDcx_TdtNf$YswKrApiF[Math.ceil(0x8)*Math.ceil(-0x14c)+-0x5*-parseInt(0x583)+parseFloat(-parseInt(0x112f))]]=SgOvjln$l,KVirFSebUurN_yyrhQe[wxHAjOyBKzCp_BX(0xcf)](typeof module,WlQQvDcx_TdtNf$YswKrApiF[-parseInt(0x2e7)*Math.floor(-0x5)+-parseInt(0x130e)+parseInt(-0x1)*-0x48c])&&(gU_$JJsxOpH[WlQQvDcx_TdtNf$YswKrApiF[0x1*Math.floor(-0xc31)+-0x1*parseInt(0x1216)+0x1e49]]=module);continue;}break;}}(global,require);
