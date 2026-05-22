import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Activity,
  ArrowRight,
  BookOpen,
  Calculator,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  Edit3,
  FastForward,
  Gauge,
  HelpCircle,
  MapPinned,
  MousePointerClick,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Route,
  Server,
  Table2,
  Trash2,
  TriangleAlert,
  Wand2
} from 'lucide-react';
import './styles.css';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8080';

const defaultGraph = {
  source: 'Склад',
  target: 'Клиент',
  nodes: ['Склад', 'ТК-1', 'ТК-2', 'Пункт-A', 'Пункт-B', 'Клиент'],
  edges: [
    { from: 'Склад', to: 'ТК-1', weight: 6 },
    { from: 'Склад', to: 'ТК-2', weight: 7 },
    { from: 'ТК-1', to: 'Пункт-A', weight: 5 },
    { from: 'ТК-1', to: 'Пункт-B', weight: -4 },
    { from: 'ТК-2', to: 'Пункт-A', weight: -3 },
    { from: 'ТК-2', to: 'Пункт-B', weight: 9 },
    { from: 'Пункт-A', to: 'Клиент', weight: 4 },
    { from: 'Пункт-B', to: 'Пункт-A', weight: 2 },
    { from: 'Пункт-B', to: 'Клиент', weight: 3 }
  ]
};

const demoGraphs = [
  {
    title: 'Доставка со скидками',
    description: 'Показывает отрицательные ребра: скидки и компенсации.',
    graph: defaultGraph
  },
  {
    title: 'Маршруты между аудиториями',
    description: 'Простой учебный пример для объяснения на защите.',
    graph: {
      source: 'Ауд. 101',
      target: 'Буфет',
      nodes: ['Ауд. 101', 'Лестница', 'Лифт', 'Коридор', 'Буфет'],
      edges: [
        { from: 'Ауд. 101', to: 'Лестница', weight: 4 },
        { from: 'Ауд. 101', to: 'Лифт', weight: 6 },
        { from: 'Лестница', to: 'Коридор', weight: 3 },
        { from: 'Лифт', to: 'Коридор', weight: -2 },
        { from: 'Коридор', to: 'Буфет', weight: 5 },
        { from: 'Лестница', to: 'Буфет', weight: 11 }
      ]
    }
  }
];

function distanceLabel(value) {
  return value === null || value === undefined ? '∞' : value;
}

function getEdgeKey(edge) {
  return `${edge.from}->${edge.to}`;
}

function pathKey(path) {
  const result = new Set();
  for (let i = 0; i < path.length - 1; i += 1) result.add(`${path[i]}->${path[i + 1]}`);
  return result;
}

function createNodePositions(nodes) {
  const centerX = 420;
  const centerY = 230;
  const radiusX = 310;
  const radiusY = 145;

  if (nodes.length === 1) return { [nodes[0]]: { x: centerX, y: centerY } };

  return nodes.reduce((acc, node, index) => {
    const angle = -Math.PI / 2 + (2 * Math.PI * index) / nodes.length;
    acc[node] = {
      x: centerX + radiusX * Math.cos(angle),
      y: centerY + radiusY * Math.sin(angle)
    };
    return acc;
  }, {});
}

function buildTimeline(result) {
  if (!result?.steps?.length) return [{ iterationIndex: 0, relaxationIndex: -1, label: 'Старт', kind: 'start' }];

  const items = [{ iterationIndex: 0, relaxationIndex: -1, label: 'Старт', kind: 'start' }];
  result.steps.forEach((step, stepIndex) => {
    if (stepIndex === 0) return;
    step.relaxations.forEach((relaxation, relaxationIndex) => {
      items.push({
        iterationIndex: stepIndex,
        relaxationIndex,
        label: `${relaxation.from} → ${relaxation.to}`,
        kind: relaxation.updated ? 'updated' : 'checked'
      });
    });
  });
  return items;
}

function getActiveData(result, timelineItem) {
  const activeStep = result?.steps?.[timelineItem.iterationIndex];
  const activeRelaxation = activeStep?.relaxations?.[timelineItem.relaxationIndex];
  const previousRelaxation = activeStep?.relaxations?.[timelineItem.relaxationIndex - 1];
  const distances = activeRelaxation?.distancesAfter || activeStep?.distances || result?.finalDistances || {};
  return { activeStep, activeRelaxation, previousRelaxation, distances };
}

function cloneGraph(graph) {
  return {
    ...graph,
    nodes: [...graph.nodes],
    edges: graph.edges.map((edge) => ({ ...edge }))
  };
}

function GraphView({ graph, result, timelineItem, showHints }) {
  const positions = useMemo(() => createNodePositions(graph.nodes), [graph.nodes]);
  const shortestEdges = pathKey(result?.path || []);
  const { activeStep, activeRelaxation, distances } = getActiveData(result, timelineItem);
  const activeEdgeKey = activeRelaxation ? `${activeRelaxation.from}->${activeRelaxation.to}` : '';
  const updatedNode = activeRelaxation?.updated ? activeRelaxation.to : '';

  return (
    <div className="graph-card">
      <div className="card-title-row">
        <div>
          <p className="eyebrow">Визуализация графа</p>
          <h2>Пошаговая релаксация ребер</h2>
        </div>
        <div className="legend">
          <span><i className="legend-dot active" /> проверяется</span>
          <span><i className="legend-dot updated" /> улучшение</span>
          <span><i className="legend-dot path" /> итоговый путь</span>
        </div>
      </div>

      {showHints && (
        <div className="hint-strip">
          <MousePointerClick size={17} />
          Двигайте ползунок или нажмите «Анимация»: оранжевое ребро проверяется, фиолетовое означает изменение расстояния.
        </div>
      )}

      <svg viewBox="0 0 840 470" className="graph-svg" role="img" aria-label="Интерактивный граф для алгоритма Форда-Беллмана">
        <defs>
          <filter id="softGlow" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="5" result="coloredBlur" />
            <feMerge>
              <feMergeNode in="coloredBlur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill="#7b84a8" />
          </marker>
          <marker id="arrowActive" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill="#ea580c" />
          </marker>
          <marker id="arrowUpdated" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill="#7c3aed" />
          </marker>
          <marker id="arrowPath" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill="#0f9f6e" />
          </marker>
        </defs>

        {graph.edges.map((edge, index) => {
          const start = positions[edge.from];
          const end = positions[edge.to];
          if (!start || !end) return null;

          const key = getEdgeKey(edge);
          const isPath = shortestEdges.has(key);
          const isActive = key === activeEdgeKey;
          const isUpdated = isActive && activeRelaxation?.updated;
          const dx = end.x - start.x;
          const dy = end.y - start.y;
          const length = Math.sqrt(dx * dx + dy * dy) || 1;
          const offsetX = (dx / length) * 48;
          const offsetY = (dy / length) * 48;
          const startX = start.x + offsetX;
          const startY = start.y + offsetY;
          const endX = end.x - offsetX;
          const endY = end.y - offsetY;
          const midX = (startX + endX) / 2;
          const midY = (startY + endY) / 2;
          const curve = index % 2 === 0 ? 18 : -18;
          const normalX = (-dy / length) * curve;
          const normalY = (dx / length) * curve;
          const pathData = `M ${startX} ${startY} Q ${midX + normalX} ${midY + normalY} ${endX} ${endY}`;
          const className = [
            'edge',
            isPath ? 'edge-path' : '',
            isActive ? 'edge-active' : '',
            isUpdated ? 'edge-updated' : ''
          ].filter(Boolean).join(' ');
          const marker = isPath ? 'url(#arrowPath)' : isUpdated ? 'url(#arrowUpdated)' : isActive ? 'url(#arrowActive)' : 'url(#arrow)';

          return (
            <g key={`${edge.from}-${edge.to}-${index}`} className={isActive ? 'edge-group active-edge-group' : 'edge-group'}>
              <path d={pathData} className={className} markerEnd={marker} />
              {isActive && <path d={pathData} className="edge-flow" />}
              {isActive && (
                <circle className={isUpdated ? 'runner runner-updated' : 'runner'} r="6">
                  <animateMotion dur="1.05s" repeatCount="indefinite" path={pathData} />
                </circle>
              )}
              <g transform={`translate(${midX + normalX} ${midY + normalY})`} className={isActive ? 'weight-bounce' : ''}>
                <rect x="-24" y="-16" width="48" height="32" rx="12" className={edge.weight < 0 ? 'weight negative' : 'weight'} />
                <text textAnchor="middle" dominantBaseline="middle" className="weight-text">{edge.weight}</text>
              </g>
            </g>
          );
        })}

        {graph.nodes.map((node) => {
          const position = positions[node];
          if (!position) return null;
          const isSource = node === graph.source;
          const isTarget = node === graph.target;
          const isActiveNode = activeRelaxation?.from === node || activeRelaxation?.to === node;
          const isUpdatedNode = updatedNode === node;

          return (
            <g key={node} transform={`translate(${position.x} ${position.y})`} className={isActiveNode ? 'node-group node-pulse' : 'node-group'}>
              {isUpdatedNode && <circle r="52" className="node-update-ring" />}
              <circle r="43" className={`node ${isSource ? 'source' : ''} ${isTarget ? 'target' : ''} ${isUpdatedNode ? 'updated-node' : ''}`} />
              <text y="-8" textAnchor="middle" className="node-title">{node}</text>
              <text y="16" textAnchor="middle" className={isUpdatedNode ? 'node-distance distance-changed' : 'node-distance'}>
                d = {distanceLabel(distances[node])}
              </text>
            </g>
          );
        })}
      </svg>

      <div className="graph-footer">
        <span>Итерация: <b>{activeStep?.iteration ?? 0}</b></span>
        <span>Шаг: <b>{timelineItem.label}</b></span>
        <span>Обновление: <b>{activeRelaxation?.updated ? 'да' : 'нет'}</b></span>
      </div>
    </div>
  );
}

function GraphEditor({ graph, setGraph, onSolve }) {
  const [nodeName, setNodeName] = useState('');
  const [edgeForm, setEdgeForm] = useState({ from: graph.nodes[0] || '', to: graph.nodes[1] || '', weight: 1 });
  const [editorMessage, setEditorMessage] = useState('');

  useEffect(() => {
    setEdgeForm((current) => ({
      from: graph.nodes.includes(current.from) ? current.from : graph.nodes[0] || '',
      to: graph.nodes.includes(current.to) ? current.to : graph.nodes[1] || graph.nodes[0] || '',
      weight: current.weight
    }));
  }, [graph.nodes]);

  function showMessage(text) {
    setEditorMessage(text);
    window.setTimeout(() => setEditorMessage(''), 2200);
  }

  function addNode() {
    const cleanName = nodeName.trim();
    if (!cleanName) return showMessage('Введите название вершины.');
    if (graph.nodes.includes(cleanName)) return showMessage('Такая вершина уже есть.');

    setGraph((current) => ({
      ...current,
      nodes: [...current.nodes, cleanName],
      target: current.target || cleanName,
      source: current.source || cleanName
    }));
    setNodeName('');
    showMessage('Вершина добавлена. Теперь можно создать ребро.');
  }

  function removeNode(node) {
    if (graph.nodes.length <= 2) return showMessage('Для демонстрации нужно минимум две вершины.');

    const nextNodes = graph.nodes.filter((item) => item !== node);
    setGraph((current) => ({
      ...current,
      nodes: nextNodes,
      edges: current.edges.filter((edge) => edge.from !== node && edge.to !== node),
      source: current.source === node ? nextNodes[0] : current.source,
      target: current.target === node ? nextNodes[nextNodes.length - 1] : current.target
    }));
    showMessage('Вершина и связанные ребра удалены.');
  }

  function addEdge() {
    if (!edgeForm.from || !edgeForm.to) return showMessage('Выберите начало и конец ребра.');
    if (edgeForm.from === edgeForm.to) return showMessage('Петли не добавляем, чтобы пример был проще объяснять.');

    setGraph((current) => ({
      ...current,
      edges: [...current.edges, { from: edgeForm.from, to: edgeForm.to, weight: Number(edgeForm.weight) }]
    }));
    showMessage('Ребро добавлено. Нажмите «Пересчитать».');
  }

  function removeEdge(index) {
    setGraph((current) => ({
      ...current,
      edges: current.edges.filter((_, edgeIndex) => edgeIndex !== index)
    }));
    showMessage('Ребро удалено.');
  }

  function updateEndpoint(field, value) {
    setGraph((current) => ({ ...current, [field]: value }));
  }

  function resetGraph() {
    setGraph(cloneGraph(defaultGraph));
    showMessage('Вернули пример с доставкой.');
  }

  function loadDemo(graphExample) {
    setGraph(cloneGraph(graphExample.graph));
    showMessage(`Загружен пример: ${graphExample.title}.`);
  }

  return (
    <div className="panel editor-panel">
      <div className="panel-header"><Edit3 size={19} /> Редактор графа</div>

      <div className="user-flow">
        <div><b>1</b><span>Выберите вершины</span></div>
        <div><b>2</b><span>Добавьте ребра и веса</span></div>
        <div><b>3</b><span>Нажмите «Пересчитать»</span></div>
      </div>

      <div className="demo-buttons">
        {demoGraphs.map((item) => (
          <button key={item.title} className="demo-preset" onClick={() => loadDemo(item)} title={item.description}>
            <Wand2 size={16} /> {item.title}
          </button>
        ))}
      </div>

      <div className="editor-grid two-columns">
        <label>
          Начальная вершина
          <select value={graph.source} onChange={(event) => updateEndpoint('source', event.target.value)}>
            {graph.nodes.map((node) => <option key={node} value={node}>{node}</option>)}
          </select>
        </label>
        <label>
          Конечная вершина
          <select value={graph.target} onChange={(event) => updateEndpoint('target', event.target.value)}>
            {graph.nodes.map((node) => <option key={node} value={node}>{node}</option>)}
          </select>
        </label>
      </div>

      <div className="editor-block">
        <b>Вершины</b>
        <div className="chips">
          {graph.nodes.map((node) => (
            <span className="chip" key={node}>
              {node}
              <button type="button" onClick={() => removeNode(node)} aria-label={`Удалить ${node}`}>×</button>
            </span>
          ))}
        </div>
        <div className="inline-form">
          <input value={nodeName} onChange={(event) => setNodeName(event.target.value)} placeholder="Например: Склад-2" />
          <button className="small-button" onClick={addNode}><Plus size={16} /> Добавить</button>
        </div>
      </div>

      <div className="editor-block">
        <b>Ребра</b>
        <p className="field-help">Отрицательный вес можно объяснять как скидку, бонус или компенсацию на маршруте.</p>
        <div className="editor-grid edge-form">
          <label>
            Откуда
            <select value={edgeForm.from} onChange={(event) => setEdgeForm({ ...edgeForm, from: event.target.value })}>
              {graph.nodes.map((node) => <option key={node} value={node}>{node}</option>)}
            </select>
          </label>
          <label>
            Куда
            <select value={edgeForm.to} onChange={(event) => setEdgeForm({ ...edgeForm, to: event.target.value })}>
              {graph.nodes.map((node) => <option key={node} value={node}>{node}</option>)}
            </select>
          </label>
          <label>
            Вес
            <input type="number" value={edgeForm.weight} onChange={(event) => setEdgeForm({ ...edgeForm, weight: event.target.value })} />
          </label>
          <button className="small-button edge-add" onClick={addEdge}><Plus size={16} /> Ребро</button>
        </div>

        <div className="edge-table">
          {graph.edges.map((edge, index) => (
            <div className="edge-row" key={`${edge.from}-${edge.to}-${edge.weight}-${index}`}>
              <span>{edge.from} → {edge.to}</span>
              <b>{edge.weight}</b>
              <button type="button" onClick={() => removeEdge(index)} aria-label="Удалить ребро"><Trash2 size={15} /></button>
            </div>
          ))}
        </div>
      </div>

      {editorMessage && <div className="editor-message"><CheckCircle2 size={16} /> {editorMessage}</div>}

      <div className="editor-actions">
        <button className="secondary" onClick={resetGraph}><RotateCcw size={17} /> Пример</button>
        <button className="primary" onClick={onSolve}><Calculator size={17} /> Пересчитать</button>
      </div>
    </div>
  );
}

function DistanceTable({ result, graph, timelineItem }) {
  const { activeRelaxation, distances } = getActiveData(result, timelineItem);
  const changedNode = activeRelaxation?.updated ? activeRelaxation.to : '';

  return (
    <div className="panel">
      <div className="panel-header"><Table2 size={19} /> Таблица меток расстояний</div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>{graph.nodes.map((node) => <th key={node}>{node}</th>)}</tr>
          </thead>
          <tbody>
            <tr>{graph.nodes.map((node) => <td className={node === changedNode ? 'td-changed' : ''} key={node}>{distanceLabel(distances[node])}</td>)}</tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

function RelaxationPanel({ result, timelineItem }) {
  const { activeStep, activeRelaxation } = getActiveData(result, timelineItem);

  return (
    <div className="panel relaxation-panel">
      <div className="panel-header"><Activity size={19} /> Проверка ребра</div>
      {!activeRelaxation ? (
        <div className="start-explain">
          <b>Начало алгоритма</b>
          <p>Расстояние до стартовой вершины равно 0, остальные вершины получают значение бесконечности.</p>
        </div>
      ) : (
        <div className={activeRelaxation.updated ? 'relax-card success' : 'relax-card'}>
          <span className="iteration-pill">Итерация {activeStep.iteration}</span>
          <h3>{activeRelaxation.from} → {activeRelaxation.to}</h3>
          <p>
            Проверяем, станет ли путь до вершины «{activeRelaxation.to}» дешевле, если пройти через «{activeRelaxation.from}».
          </p>
          <div className="formula-box">
            Старое значение: {distanceLabel(activeRelaxation.oldDistance)}<br />
            Новое значение: {distanceLabel(activeRelaxation.newDistance)}
          </div>
          <b className={activeRelaxation.updated ? 'status-good' : 'status-calm'}>
            {activeRelaxation.updated ? 'Метка изменилась — найден более выгодный путь.' : 'Метка не изменилась — путь не стал лучше.'}
          </b>
        </div>
      )}
    </div>
  );
}

function TimelineRail({ timeline, timelineIndex, setTimelineIndex }) {
  const visible = timeline.slice(Math.max(0, timelineIndex - 4), Math.min(timeline.length, timelineIndex + 5));
  const offset = Math.max(0, timelineIndex - 4);

  return (
    <div className="timeline-rail" aria-label="Последние шаги алгоритма">
      {visible.map((item, localIndex) => {
        const realIndex = offset + localIndex;
        const className = [
          'timeline-dot',
          realIndex === timelineIndex ? 'current' : '',
          item.kind === 'updated' ? 'updated' : ''
        ].filter(Boolean).join(' ');
        return (
          <button key={`${item.label}-${realIndex}`} className={className} onClick={() => setTimelineIndex(realIndex)} title={item.label}>
            {realIndex + 1}
          </button>
        );
      })}
    </div>
  );
}

function App() {
  const [graph, setGraph] = useState(defaultGraph);
  const [result, setResult] = useState(null);
  const [timelineIndex, setTimelineIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const [serverError, setServerError] = useState('');
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState(850);
  const [showHints, setShowHints] = useState(true);

  const timeline = useMemo(() => buildTimeline(result), [result]);
  const timelineItem = timeline[Math.min(timelineIndex, timeline.length - 1)] || timeline[0];
  const progress = timeline.length <= 1 ? 0 : Math.round((timelineIndex / (timeline.length - 1)) * 100);

  async function solve() {
    setLoading(true);
    setServerError('');
    setIsPlaying(false);

    try {
      const response = await fetch(`${API_URL}/api/solve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(graph)
      });

      if (!response.ok) throw new Error('Сервер вернул ошибку. Проверьте, запущен ли C++ backend.');

      const data = await response.json();
      setResult(data);
      setTimelineIndex(0);
    } catch (error) {
      setServerError(error.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { solve(); }, []);

  useEffect(() => {
    if (!isPlaying) return undefined;

    const timer = setInterval(() => {
      setTimelineIndex((current) => {
        if (current >= timeline.length - 1) {
          setIsPlaying(false);
          return current;
        }
        return current + 1;
      });
    }, speed);

    return () => clearInterval(timer);
  }, [isPlaying, timeline.length, speed]);

  const answerText = useMemo(() => {
    if (!result) return 'Нажмите «Рассчитать», чтобы получить решение.';
    if (result.hasNegativeCycle) return 'В графе обнаружен отрицательный цикл, корректный кратчайший путь не определен.';
    if (!result.path?.length) return 'Маршрут до целевой вершины не найден.';
    return `${result.path.join(' → ')}. Стоимость: ${result.targetDistance} у.е.`;
  }, [result]);

  return (
    <main className="page">
      <section className="hero">
        <div className="hero-content">
          <div className="badge"><CircleDot size={16} /> Курсовой проект</div>
          <h1>Алгоритм Форда–Беллмана</h1>
          <p>
            Учебный стенд показывает, как алгоритм шаг за шагом проверяет ребра,
            уменьшает метки расстояний и восстанавливает итоговый кратчайший маршрут.
          </p>
          <div className="hero-actions">
            <button className="primary" onClick={solve} disabled={loading}><Play size={18} /> {loading ? 'Расчет...' : 'Рассчитать'}</button>
            <button className="secondary" onClick={() => setTimelineIndex(0)}><RotateCcw size={18} /> В начало</button>
            <button className="secondary" onClick={() => setTimelineIndex(Math.max(timeline.length - 1, 0))}><FastForward size={18} /> К ответу</button>
            <button className="ghost" onClick={() => setShowHints((value) => !value)}><HelpCircle size={18} /> {showHints ? 'Скрыть подсказки' : 'Показать подсказки'}</button>
          </div>
        </div>
        <div className="hero-card">
          <div className="mini-stat"><Server size={20} /><span>Алгоритм считает C++ backend</span></div>
          <div className="mini-stat"><MapPinned size={20} /><span>{graph.nodes.length} вершин и {graph.edges.length} ребер</span></div>
          <div className="mini-stat"><Calculator size={20} /><span>Сложность: O(V · E)</span></div>
        </div>
      </section>

      {serverError && <div className="error"><TriangleAlert size={18} /> {serverError}</div>}

      <section className="layout">
        <div className="left-column">
          <GraphView graph={graph} result={result} timelineItem={timelineItem} showHints={showHints} />

          <div className="stepper panel">
            <div className="stepper-head">
              <div>
                <p className="eyebrow">Демонстрация</p>
                <h3>{timelineItem.label}</h3>
              </div>
              <div className="progress-label">{progress}%</div>
            </div>

            <div className="progress-track"><span style={{ width: `${progress}%` }} /></div>

            <input
              type="range"
              min="0"
              max={Math.max(timeline.length - 1, 0)}
              value={Math.min(timelineIndex, Math.max(timeline.length - 1, 0))}
              onChange={(event) => {
                setIsPlaying(false);
                setTimelineIndex(Number(event.target.value));
              }}
            />

            <TimelineRail timeline={timeline} timelineIndex={timelineIndex} setTimelineIndex={(value) => {
              setIsPlaying(false);
              setTimelineIndex(value);
            }} />

            <div className="demo-controls">
              <button className="secondary" onClick={() => setTimelineIndex((value) => Math.max(value - 1, 0))}><ChevronLeft size={17} /> Назад</button>
              <button className="primary" onClick={() => setIsPlaying((value) => !value)}>
                {isPlaying ? <Pause size={17} /> : <Play size={17} />}
                {isPlaying ? 'Пауза' : 'Анимация'}
              </button>
              <button className="secondary" onClick={() => setTimelineIndex((value) => Math.min(value + 1, timeline.length - 1))}>Вперед <ChevronRight size={17} /></button>
              <label className="speed-control">
                <Gauge size={17} /> Скорость
                <select value={speed} onChange={(event) => setSpeed(Number(event.target.value))}>
                  <option value={1200}>Медленно</option>
                  <option value={850}>Нормально</option>
                  <option value={520}>Быстро</option>
                </select>
              </label>
            </div>
          </div>

          <DistanceTable result={result} graph={graph} timelineItem={timelineItem} />
        </div>

        <div className="right-column">
          <GraphEditor graph={graph} setGraph={setGraph} onSolve={solve} />

          <div className="answer-card">
            <p className="eyebrow">Прикладная задача</p>
            <h3>Минимальная стоимость доставки</h3>
            <p>{answerText}</p>
            {result?.path?.length > 0 && (
              <div className="route-line">
                <Route size={18} />
                {result.path.map((node, index) => (
                  <React.Fragment key={`${node}-${index}`}>
                    <span>{node}</span>
                    {index < result.path.length - 1 && <ArrowRight size={16} />}
                  </React.Fragment>
                ))}
              </div>
            )}
          </div>

          <RelaxationPanel result={result} timelineItem={timelineItem} />

          <div className="panel theory-panel">
            <div className="panel-header"><BookOpen size={19} /> Как объяснять на защите</div>
            <div className="topic-grid">
              <div className="topic"><b>1. Инициализация</b><span>Стартовая вершина получает 0, остальные — бесконечность.</span></div>
              <div className="topic"><b>2. Релаксация</b><span>Проверяем каждое ребро и пытаемся уменьшить расстояние до конечной вершины.</span></div>
              <div className="topic"><b>3. Повтор V − 1 раз</b><span>Улучшения постепенно распространяются по графу.</span></div>
              <div className="topic"><b>4. Отрицательные веса</b><span>Форд–Беллман подходит для задач со скидками, штрафами и компенсациями.</span></div>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}

createRoot(document.getElementById('root')).render(<App />);
