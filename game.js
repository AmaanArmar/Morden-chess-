const boardEl = document.getElementById("board");
const rankLabels = document.getElementById("rankLabels");
const fileLabels = document.getElementById("fileLabels");
const statusText = document.getElementById("statusText");
const moveLog = document.getElementById("moveLog");
const alphaCard = document.getElementById("alphaCard");
const bravoCard = document.getElementById("bravoCard");
const modal = document.getElementById("modal");
const modalTitle = document.getElementById("modalTitle");

const icons = {
  k: "🎖️", q: "🛩️", r: "🛡️", b: "🚁", n: "🚙", p: "🪖"
};
const names = { k: "Commander", q: "Drone", r: "Artillery", b: "Chopper", n: "Scout", p: "Infantry" };
const files = ["a", "b", "c", "d", "e", "f", "g", "h"];

let board, turn, selected, legalMoves, lastMove, moveHistory, castling, enPassant, gameOver;

function initialBoard() {
  const empty = () => Array(8).fill(null);
  const b = Array.from({ length: 8 }, empty);
  const order = ["r", "n", "b", "q", "k", "b", "n", "r"];
  for (let c = 0; c < 8; c++) {
    b[0][c] = { type: order[c], color: "bravo", moved: false };
    b[1][c] = { type: "p", color: "bravo", moved: false };
    b[6][c] = { type: "p", color: "alpha", moved: false };
    b[7][c] = { type: order[c], color: "alpha", moved: false };
  }
  return b;
}

function resetGame() {
  board = initialBoard();
  turn = "alpha";
  selected = null;
  legalMoves = [];
  lastMove = null;
  moveHistory = [];
  castling = { alphaK: true, alphaQ: true, bravoK: true, bravoQ: true };
  enPassant = null;
  gameOver = false;
  modal.hidden = true;
  moveLog.innerHTML = '<div class="log-empty">Awaiting first deployment</div>';
  updateStatus();
  render();
}

function updateStatus() {
  const label = turn === "alpha" ? "ALPHA TEAM TURN" : "BRAVO TEAM TURN";
  statusText.textContent = label;
  alphaCard.classList.toggle("active", turn === "alpha");
  bravoCard.classList.toggle("active", turn === "bravo");
}

function render() {
  boardEl.innerHTML = "";
  const checkedKing = findKing(turn) && isInCheck(turn) ? findKing(turn) : null;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const sq = document.createElement("button");
      sq.className = `square ${(r + c) % 2 ? "dark" : "light"}`;
      sq.dataset.row = r;
      sq.dataset.col = c;
      sq.setAttribute("aria-label", `${files[c]}${8 - r}`);
      if (selected && selected.r === r && selected.c === c) sq.classList.add("selected");
      if (lastMove && ((lastMove.from.r === r && lastMove.from.c === c) || (lastMove.to.r === r && lastMove.to.c === c))) sq.classList.add("last");
      if (legalMoves.some(m => m.r === r && m.c === c)) sq.classList.add(board[r][c] ? "capture" : "legal");
      if (checkedKing && checkedKing.r === r && checkedKing.c === c) sq.classList.add("check");

      const piece = board[r][c];
      if (piece) {
        const span = document.createElement("span");
        span.className = `piece ${piece.color}`;
        span.textContent = icons[piece.type];
        span.title = `${piece.color === "alpha" ? "Alpha" : "Bravo"} ${names[piece.type]}`;
        sq.appendChild(span);
      }
      sq.addEventListener("click", () => handleSquare(r, c));
      boardEl.appendChild(sq);
    }
  }

  rankLabels.innerHTML = "";
  for (let r = 0; r < 8; r++) {
    const span = document.createElement("span");
    span.textContent = 8 - r;
    rankLabels.appendChild(span);
  }
  fileLabels.innerHTML = "";
  files.forEach(f => {
    const span = document.createElement("span");
    span.textContent = f.toUpperCase();
    fileLabels.appendChild(span);
  });
}

function handleSquare(r, c) {
  if (gameOver) return;
  const piece = board[r][c];
  if (selected) {
    const move = legalMoves.find(m => m.r === r && m.c === c);
    if (move) {
      makeMove(selected, move);
      return;
    }
  }
  if (piece && piece.color === turn) {
    selected = { r, c };
    legalMoves = getLegalMoves(r, c);
  } else {
    selected = null;
    legalMoves = [];
  }
  render();
}

function makeMove(from, move) {
  const piece = board[from.r][from.c];
  const captured = board[move.r][move.c];
  const notationFrom = `${files[from.c]}${8 - from.r}`;
  const notationTo = `${files[move.c]}${8 - move.r}`;

  board[move.r][move.c] = piece;
  board[from.r][from.c] = null;
  piece.moved = true;

  if (piece.type === "p" && move.enPassant) {
    board[from.r][move.c] = null;
  }

  if (piece.type === "k" && Math.abs(move.c - from.c) === 2) {
    const rookFromC = move.c > from.c ? 7 : 0;
    const rookToC = move.c > from.c ? 5 : 3;
    board[move.r][rookToC] = board[move.r][rookFromC];
    board[move.r][rookFromC] = null;
    if (board[move.r][rookToC]) board[move.r][rookToC].moved = true;
  }

  if (piece.type === "p" && (move.r === 0 || move.r === 7)) {
    piece.type = "q";
  }

  if (piece.type === "p" && Math.abs(move.r - from.r) === 2) {
    enPassant = { r: (move.r + from.r) / 2, c: move.c };
  } else {
    enPassant = null;
  }

  updateCastlingRights(piece, from);
  lastMove = { from: { r: from.r, c: from.c }, to: { r: move.r, c: move.c } };
  moveHistory.push({ turn, from: notationFrom, to: notationTo, captured: !!captured || !!move.enPassant });
  renderMoveLog(captured || move.enPassant);

  selected = null;
  legalMoves = [];
  turn = turn === "alpha" ? "bravo" : "alpha";

  updateStatus();
  render();
  checkGameEnd();
}

function updateCastlingRights(piece, from) {
  if (piece.type === "k") {
    castling[piece.color + "K"] = false;
    castling[piece.color + "Q"] = false;
  }
  if (piece.type === "r") {
    if (piece.color === "alpha" && from.r === 7 && from.c === 0) castling.alphaQ = false;
    if (piece.color === "alpha" && from.r === 7 && from.c === 7) castling.alphaK = false;
    if (piece.color === "bravo" && from.r === 0 && from.c === 0) castling.bravoQ = false;
    if (piece.color === "bravo" && from.r === 0 && from.c === 7) castling.bravoK = false;
  }
}

function renderMoveLog(captured) {
  if (moveHistory.length === 1) moveLog.innerHTML = "";
  const move = moveHistory[moveHistory.length - 1];
  const row = document.createElement("div");
  row.className = "log-row";
  row.innerHTML = `<span class="turn">${String(moveHistory.length).padStart(2, "0")}</span><strong>${move.from} — ${move.to}</strong><span class="${captured ? "capture" : ""}">${captured ? "HIT" : "MOVE"}</span>`;
  moveLog.prepend(row);
}

function getLegalMoves(r, c) {
  const piece = board[r][c];
  if (!piece) return [];
  const moves = getPseudoMoves(r, c);
  return moves.filter(move => {
    const snapshot = cloneBoard();
    const moved = snapshot[r][c];
    snapshot[move.r][move.c] = moved;
    snapshot[r][c] = null;
    if (move.enPassant) snapshot[r][move.c] = null;
    if (moved.type === "k" && Math.abs(move.c - c) === 2) {
      const rookFrom = move.c > c ? 7 : 0;
      const rookTo = move.c > c ? 5 : 3;
      snapshot[move.r][rookTo] = snapshot[move.r][rookFrom];
      snapshot[move.r][rookFrom] = null;
    }
    return !isInCheckOn(piece.color, snapshot);
  });
}

function getPseudoMoves(r, c) {
  const piece = board[r][c];
  const moves = [];
  const add = (rr, cc, extra = {}) => {
    if (rr < 0 || rr > 7 || cc < 0 || cc > 7) return false;
    const target = board[rr][cc];
    if (!target) { moves.push({ r: rr, c: cc, ...extra }); return true; }
    if (target.color !== piece.color) moves.push({ r: rr, c: cc, ...extra });
    return false;
  };

  if (piece.type === "p") {
    const dir = piece.color === "alpha" ? -1 : 1;
    const start = piece.color === "alpha" ? 6 : 1;
    if (r + dir >= 0 && r + dir < 8 && !board[r + dir][c]) {
      moves.push({ r: r + dir, c });
      if (r === start && !board[r + 2 * dir][c]) moves.push({ r: r + 2 * dir, c });
    }
    for (const dc of [-1, 1]) {
      const rr = r + dir, cc = c + dc;
      if (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) {
        if (board[rr][cc] && board[rr][cc].color !== piece.color) moves.push({ r: rr, c: cc });
        if (enPassant && enPassant.r === rr && enPassant.c === cc) moves.push({ r: rr, c: cc, enPassant: true });
      }
    }
  }

  if (piece.type === "n") {
    for (const [dr, dc] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]) add(r + dr, c + dc);
  }

  if (piece.type === "b" || piece.type === "r" || piece.type === "q") {
    const dirs = [];
    if (piece.type === "b" || piece.type === "q") dirs.push([-1,-1],[-1,1],[1,-1],[1,1]);
    if (piece.type === "r" || piece.type === "q") dirs.push([-1,0],[1,0],[0,-1],[0,1]);
    for (const [dr, dc] of dirs) {
      let rr = r + dr, cc = c + dc;
      while (add(rr, cc)) { rr += dr; cc += dc; }
    }
  }

  if (piece.type === "k") {
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if (dr || dc) add(r + dr, c + dc);
    const homeRow = piece.color === "alpha" ? 7 : 0;
    if (r === homeRow && c === 4 && !isInCheck(piece.color)) {
      if (castling[piece.color + "K"] && !board[r][5] && !board[r][6] && board[r][7]?.type === "r" && board[r][7]?.color === piece.color) {
        if (!wouldBeAttacked(r, 5, piece.color) && !wouldBeAttacked(r, 6, piece.color)) moves.push({ r, c: 6, castle: true });
      }
      if (castling[piece.color + "Q"] && !board[r][1] && !board[r][2] && !board[r][3] && board[r][0]?.type === "r" && board[r][0]?.color === piece.color) {
        if (!wouldBeAttacked(r, 3, piece.color) && !wouldBeAttacked(r, 2, piece.color)) moves.push({ r, c: 2, castle: true });
      }
    }
  }
  return moves;
}

function cloneBoard() {
  return board.map(row => row.map(piece => piece ? { ...piece } : null));
}

function findKing(color) {
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    if (board[r][c]?.type === "k" && board[r][c].color === color) return { r, c };
  }
  return null;
}

function isInCheck(color) {
  const king = findKing(color);
  return king ? isSquareAttacked(king.r, king.c, color === "alpha" ? "bravo" : "alpha", board) : true;
}

function isInCheckOn(color, snapshot) {
  let king = null;
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    if (snapshot[r][c]?.type === "k" && snapshot[r][c].color === color) king = { r, c };
  }
  return king ? isSquareAttacked(king.r, king.c, color === "alpha" ? "bravo" : "alpha", snapshot) : true;
}

function wouldBeAttacked(r, c, color) {
  return isSquareAttacked(r, c, color === "alpha" ? "bravo" : "alpha", board);
}

function isSquareAttacked(r, c, byColor, snapshot) {
  for (let rr = 0; rr < 8; rr++) for (let cc = 0; cc < 8; cc++) {
    const piece = snapshot[rr][cc];
    if (!piece || piece.color !== byColor) continue;
    if (piece.type === "p") {
      const dir = piece.color === "alpha" ? -1 : 1;
      if (rr + dir === r && (cc - 1 === c || cc + 1 === c)) return true;
    }
    if (piece.type === "n" && Math.abs(rr - r) * Math.abs(cc - c) === 2) return true;
    if (piece.type === "k" && Math.max(Math.abs(rr - r), Math.abs(cc - c)) === 1) return true;
    if (piece.type === "b" || piece.type === "q") {
      if (Math.abs(rr - r) === Math.abs(cc - c) && clearLine(rr, cc, r, c, snapshot)) return true;
    }
    if (piece.type === "r" || piece.type === "q") {
      if ((rr === r || cc === c) && clearLine(rr, cc, r, c, snapshot)) return true;
    }
  }
  return false;
}

function clearLine(r1, c1, r2, c2, snapshot) {
  const dr = Math.sign(r2 - r1), dc = Math.sign(c2 - c1);
  let r = r1 + dr, c = c1 + dc;
  while (r !== r2 || c !== c2) {
    if (snapshot[r][c]) return false;
    r += dr; c += dc;
  }
  return true;
}

function checkGameEnd() {
  let hasMove = false;
  for (let r = 0; r < 8 && !hasMove; r++) for (let c = 0; c < 8 && !hasMove; c++) {
    if (board[r][c]?.color === turn && getLegalMoves(r, c).length) hasMove = true;
  }
  if (hasMove) return;
  gameOver = true;
  if (isInCheck(turn)) {
    modalTitle.textContent = `${turn === "alpha" ? "BRAVO" : "ALPHA"} WINS`;
  } else {
    modalTitle.textContent = "STALEMATE";
  }
  modal.hidden = false;
}

document.getElementById("newGame").addEventListener("click", resetGame);
document.getElementById("playAgain").addEventListener("click", resetGame);
resetGame();
