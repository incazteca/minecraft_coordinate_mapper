import React, { useState, useRef } from 'react';

interface Point {
  x: number;
  y: number;
  label: string;
}

const CoordinatePlane: React.FC = () => {
  const [points, setPoints] = useState<Point[]>([]);
  const [viewBox, setViewBox] = useState({ x: -250, y: -250, width: 500, height: 500 });
  const [isAddingLabel, setIsAddingLabel] = useState<Point | null>(null);
  const [tempLabel, setTempLabel] = useState('');
  const [dragStart, setDragStart] = useState<{ x: number, y: number, vbX: number, vbY: number } | null>(null);
  const [hasMoved, setHasMoved] = useState(false);
  const [inputX, setInputX] = useState('');
  const [inputY, setInputY] = useState('');
  const [inputLabel, setInputLabel] = useState('');
  const svgRef = useRef<SVGSVGElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleAddPointByInput = () => {
    const x = parseFloat(inputX);
    const y = parseFloat(inputY);
    
    if (!isNaN(x) && !isNaN(y)) {
      setPoints([...points, { x, y, label: inputLabel || `(${x}, ${y})` }]);
      setInputX('');
      setInputY('');
      setInputLabel('');
    }
  };

  const handleDeletePoint = (index: number) => {
    setPoints(points.filter((_, i) => i !== index));
  };

  const handleExportJSON = () => {
    const jsonString = JSON.stringify(points, null, 2);
    const blob = new Blob([jsonString], { type: 'application/json' });
    const href = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = href;
    link.download = 'points.json';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(href);
  };

  const handleImportJSON = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const json = JSON.parse(event.target?.result as string);
        if (Array.isArray(json)) {
          // Basic validation
          const validPoints = json.filter((p: unknown) => {
            const point = p as Partial<Point>;
            return typeof point.x === 'number' && 
                   typeof point.y === 'number' && 
                   (typeof point.label === 'string' || point.label === undefined);
          }).map((p: unknown) => {
            const point = p as Point;
            return {
              x: point.x,
              y: point.y,
              label: point.label || `(${point.x}, ${point.y})`
            };
          });
          setPoints(validPoints);
        }
      } catch (error) {
        console.error('Error parsing JSON:', error);
        alert('Invalid JSON file');
      }
    };
    reader.readAsText(file);
    // Reset input so the same file can be selected again if needed
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    if (isAddingLabel) return;
    setDragStart({ x: e.clientX, y: e.clientY, vbX: viewBox.x, vbY: viewBox.y });
    setHasMoved(false);
  };

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!dragStart || !svgRef.current) return;

    const dx = e.clientX - dragStart.x;
    const dy = e.clientY - dragStart.y;

    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
      setHasMoved(true);
    }

    const svg = svgRef.current;
    const CTM = svg.getScreenCTM();
    if (!CTM) return;

    // Scale the movement according to current zoom level
    const scaleX = viewBox.width / svg.clientWidth;
    const scaleY = viewBox.height / svg.clientHeight;

    setViewBox(prev => ({
      ...prev,
      x: dragStart.vbX - dx * scaleX,
      y: dragStart.vbY - dy * scaleY
    }));
  };

  const handleMouseUp = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!dragStart) return;

    if (!hasMoved) {
      // It was a click, not a drag
      const svg = svgRef.current;
      if (svg) {
        const point = svg.createSVGPoint();
        point.x = e.clientX;
        point.y = e.clientY;
        const cursorPoint = point.matrixTransform(svg.getScreenCTM()?.inverse());
        
        const newPoint: Point = {
          x: Math.round(cursorPoint.x * 10) / 10,
          y: Math.round(cursorPoint.y * -10) / 10, // Invert SVG Y to get Cartesian Y
          label: ''
        };
        
        setIsAddingLabel(newPoint);
        setTempLabel('');
      }
    }

    setDragStart(null);
  };


  const handleLabelSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isAddingLabel) {
      setPoints([...points, { ...isAddingLabel, label: tempLabel || `(${isAddingLabel.x}, ${isAddingLabel.y})` }]);
      setIsAddingLabel(null);
      setTempLabel('');
    }
  };

  const handleZoom = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    const zoomFactor = e.deltaY > 0 ? 1.1 : 0.9;
    
    const svg = svgRef.current;
    if (!svg) return;

    const point = svg.createSVGPoint();
    point.x = e.clientX;
    point.y = e.clientY;
    const mousePos = point.matrixTransform(svg.getScreenCTM()?.inverse());

    const newWidth = viewBox.width * zoomFactor;
    const newHeight = viewBox.height * zoomFactor;

    // Adjust x and y to zoom towards mouse position
    const dx = (mousePos.x - viewBox.x) * (1 - zoomFactor);
    const dy = (mousePos.y - viewBox.y) * (1 - zoomFactor);

    setViewBox({
      x: viewBox.x + dx,
      y: viewBox.y + dy,
      width: newWidth,
      height: newHeight
    });
  };

  // Generate grid lines and labels
  const gridLines = [];
  const axisLabels = [];
  
  const startX = Math.floor(viewBox.x / 10) * 10;
  const endX = Math.ceil((viewBox.x + viewBox.width) / 10) * 10;
  const startY = Math.floor(viewBox.y / 10) * 10;
  const endY = Math.ceil((viewBox.y + viewBox.height) / 10) * 10;

  for (let i = startX; i <= endX; i += 10) {
    gridLines.push(<line key={`v-${i}`} x1={i} y1={viewBox.y} x2={i} y2={viewBox.y + viewBox.height} stroke="#eee" strokeWidth={viewBox.width / 1000} />);
    if (i % 100 === 0 && i !== 0) {
      axisLabels.push(
        <text 
          key={`lx-${i}`} 
          x={i} 
          y={viewBox.width / 50} 
          fontSize={viewBox.width / 60} 
          textAnchor="middle" 
          fill="#666"
          style={{ userSelect: 'none' }}
        >
          {i}
        </text>
      );
    }
  }
  for (let j = startY; j <= endY; j += 10) {
    gridLines.push(<line key={`h-${j}`} x1={viewBox.x} y1={j} x2={viewBox.x + viewBox.width} y2={j} stroke="#eee" strokeWidth={viewBox.width / 1000} />);
    if (j % 100 === 0 && j !== 0) {
      axisLabels.push(
        <text 
          key={`ly-${j}`} 
          x={viewBox.width / 50} 
          y={j + viewBox.width / 150} 
          fontSize={viewBox.width / 60} 
          fill="#666"
          style={{ userSelect: 'none' }}
        >
          {-j}
        </text>
      );
    }
  }

  return (
    <div style={{ width: '100vw', height: '100vh', overflow: 'hidden', position: 'relative', backgroundColor: '#f0f0f0' }}>
      <div style={{ position: 'absolute', top: 20, left: 20, zIndex: 10, background: 'white', padding: '10px', borderRadius: '8px', boxShadow: '0 2px 10px rgba(0,0,0,0.1)' }}>
        <h1 style={{ margin: 0, fontSize: '1.2rem' }}>Coordinate Mapper</h1>
        <p style={{ margin: '5px 0 0 0', fontSize: '0.8rem' }}>Drag to pan, Scroll to zoom, Click to add point.</p>
        <p style={{ margin: '5px 0 0 0', fontSize: '0.8rem' }}>Points: {points.length}</p>
        
        <div style={{ marginTop: '10px', display: 'flex', gap: '5px', alignItems: 'center' }}>
          <input
            type="number"
            placeholder="X"
            value={inputX}
            onChange={(e) => setInputX(e.target.value)}
            style={{ width: '60px', padding: '4px' }}
          />
          <input
            type="number"
            placeholder="Y"
            value={inputY}
            onChange={(e) => setInputY(e.target.value)}
            style={{ width: '60px', padding: '4px' }}
          />
          <input
            type="text"
            placeholder="Label"
            value={inputLabel}
            onChange={(e) => setInputLabel(e.target.value)}
            style={{ width: '80px', padding: '4px' }}
          />
          <button onClick={handleAddPointByInput} style={{ padding: '4px 8px' }}>Add</button>
        </div>

        <button onClick={() => setPoints([])} style={{ marginTop: '10px', width: '100%' }}>Clear All</button>
      </div>

      <div style={{ position: 'absolute', top: 20, right: 20, zIndex: 10, background: 'white', padding: '10px', borderRadius: '8px', boxShadow: '0 2px 10px rgba(0,0,0,0.1)', maxHeight: '80vh', overflowY: 'auto', minWidth: '200px' }}>
        <h3 style={{ margin: '0 0 10px 0', fontSize: '1rem' }}>Points List</h3>
        {points.length === 0 ? (
          <p style={{ margin: 0, fontSize: '0.8rem', color: '#666' }}>No points added</p>
        ) : (
          <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {points.map((p, i) => (
              <li key={i} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '5px', padding: '5px', background: '#f9f9f9', borderRadius: '4px' }}>
                <span style={{ fontSize: '0.8rem', marginRight: '10px' }}>
                  <strong>{p.label}</strong>: ({p.x}, {p.y})
                </span>
                <button 
                  onClick={() => handleDeletePoint(i)}
                  style={{ 
                    padding: '2px 6px', 
                    fontSize: '0.7rem', 
                    background: '#ff4444', 
                    color: 'white', 
                    border: 'none', 
                    borderRadius: '4px',
                    cursor: 'pointer'
                  }}
                >
                  X
                </button>
              </li>
            ))}
          </ul>
        )}
        <div style={{ marginTop: '10px', display: 'flex', gap: '5px' }}>
          <button onClick={handleExportJSON} style={{ flex: 1, padding: '5px' }}>Export JSON</button>
          <button onClick={() => fileInputRef.current?.click()} style={{ flex: 1, padding: '5px' }}>Import JSON</button>
          <input 
            type="file" 
            ref={fileInputRef} 
            onChange={handleImportJSON} 
            accept=".json" 
            style={{ display: 'none' }} 
          />
        </div>
      </div>

      <svg
        ref={svgRef}
        viewBox={`${viewBox.x} ${viewBox.y} ${viewBox.width} ${viewBox.height}`}
        style={{ width: '100%', height: '100%', cursor: dragStart ? 'grabbing' : 'crosshair', display: 'block' }}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={() => setDragStart(null)}
        onWheel={handleZoom}
      >
        {/* Background */}
        <rect x={viewBox.x} y={viewBox.y} width={viewBox.width} height={viewBox.height} fill="white" />
        
        {/* Grid Lines */}
        {gridLines}

        {/* Axis Labels */}
        {axisLabels}

        {/* Axis */}
        <line x1={viewBox.x} y1={0} x2={viewBox.x + viewBox.width} y2={0} stroke="#333" strokeWidth={viewBox.width / 500} />
        <line x1={0} y1={viewBox.y} x2={0} y2={viewBox.y + viewBox.height} stroke="#333" strokeWidth={viewBox.width / 500} />

        {/* Points */}
        {points.map((p, i) => (
          <g key={i}>
            <circle cx={p.x} cy={-p.y} r={viewBox.width / 100} fill="red" />
            <text 
              x={p.x + viewBox.width / 80} 
              y={-p.y - viewBox.width / 80} 
              fontSize={viewBox.width / 40} 
              fill="blue"
              style={{ userSelect: 'none', fontWeight: 'bold' }}
            >
              {p.label}
            </text>
          </g>
        ))}
      </svg>

      {/* Label Entry Modal-like Overlay */}
      {isAddingLabel && (
        <div style={{
          position: 'absolute',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          background: 'white',
          padding: '20px',
          borderRadius: '8px',
          boxShadow: '0 4px 20px rgba(0,0,0,0.2)',
          zIndex: 100
        }}>
          <form onSubmit={handleLabelSubmit}>
            <h3>Add Label for ({isAddingLabel.x}, {isAddingLabel.y})</h3>
            <input 
              autoFocus
              type="text" 
              value={tempLabel} 
              onChange={(e) => setTempLabel(e.target.value)}
              placeholder="Enter point label..."
              style={{ padding: '8px', width: '200px', marginBottom: '10px', display: 'block' }}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button type="button" onClick={() => setIsAddingLabel(null)}>Cancel</button>
              <button type="submit">Add Point</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default CoordinatePlane;
