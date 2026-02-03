import React, { useState, useRef } from 'react';

interface Point {
  x: number;
  y: number;
  label: string;
}

const CoordinatePlane: React.FC = () => {
  const [points, setPoints] = useState<Point[]>([]);
  const [viewBox, setViewBox] = useState({ x: -50, y: -50, width: 100, height: 100 });
  const [isAddingLabel, setIsAddingLabel] = useState<Point | null>(null);
  const [tempLabel, setTempLabel] = useState('');
  const svgRef = useRef<SVGSVGElement>(null);

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (isAddingLabel) return;

    const svg = svgRef.current;
    if (!svg) return;

    const point = svg.createSVGPoint();
    point.x = e.clientX;
    point.y = e.clientY;

    const cursorPoint = point.matrixTransform(svg.getScreenCTM()?.inverse());
    
    // Create a new point at clicked location
    const newPoint: Point = {
      x: Math.round(cursorPoint.x * 10) / 10,
      y: Math.round(cursorPoint.y * 10) / 10,
      label: ''
    };
    
    setIsAddingLabel(newPoint);
    setTempLabel('');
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

  // Generate grid lines
  const gridLines = [];
  const startX = Math.floor(viewBox.x / 10) * 10;
  const endX = Math.ceil((viewBox.x + viewBox.width) / 10) * 10;
  const startY = Math.floor(viewBox.y / 10) * 10;
  const endY = Math.ceil((viewBox.y + viewBox.height) / 10) * 10;

  for (let i = startX; i <= endX; i += 10) {
    gridLines.push(<line key={`v-${i}`} x1={i} y1={viewBox.y} x2={i} y2={viewBox.y + viewBox.height} stroke="#ccc" strokeWidth={viewBox.width / 500} />);
  }
  for (let j = startY; j <= endY; j += 10) {
    gridLines.push(<line key={`h-${j}`} x1={viewBox.x} y1={j} x2={viewBox.x + viewBox.width} y2={j} stroke="#ccc" strokeWidth={viewBox.width / 500} />);
  }

  return (
    <div style={{ width: '100vw', height: '100vh', overflow: 'hidden', position: 'relative', backgroundColor: '#f0f0f0' }}>
      <div style={{ position: 'absolute', top: 20, left: 20, zIndex: 10, background: 'white', padding: '10px', borderRadius: '8px', boxShadow: '0 2px 10px rgba(0,0,0,0.1)' }}>
        <h1 style={{ margin: 0, fontSize: '1.2rem' }}>Coordinate Mapper</h1>
        <p style={{ margin: '5px 0 0 0', fontSize: '0.8rem' }}>Click to add point, scroll to zoom.</p>
        <p style={{ margin: '5px 0 0 0', fontSize: '0.8rem' }}>Points: {points.length}</p>
        <button onClick={() => setPoints([])} style={{ marginTop: '10px' }}>Clear All</button>
      </div>

      <svg
        ref={svgRef}
        viewBox={`${viewBox.x} ${viewBox.y} ${viewBox.width} ${viewBox.height}`}
        style={{ width: '100%', height: '100%', cursor: 'crosshair', display: 'block' }}
        onMouseDown={handleSvgClick}
        onWheel={handleZoom}
      >
        {/* Background */}
        <rect x={viewBox.x} y={viewBox.y} width={viewBox.width} height={viewBox.height} fill="white" />
        
        {/* Grid Lines */}
        {gridLines}

        {/* Axis */}
        <line x1={viewBox.x} y1={0} x2={viewBox.x + viewBox.width} y2={0} stroke="black" strokeWidth={viewBox.width / 300} />
        <line x1={0} y1={viewBox.y} x2={0} y2={viewBox.y + viewBox.height} stroke="black" strokeWidth={viewBox.width / 300} />

        {/* Points */}
        {points.map((p, i) => (
          <g key={i}>
            <circle cx={p.x} cy={p.y} r={viewBox.width / 100} fill="red" />
            <text 
              x={p.x + viewBox.width / 80} 
              y={p.y - viewBox.width / 80} 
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
