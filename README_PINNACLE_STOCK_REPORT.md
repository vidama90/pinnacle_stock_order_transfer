# Pinnacle Stock Report Application

## Overview
The Pinnacle Stock Report is a comprehensive SAP UI5 application designed to manage and view stock-related data through two main interfaces:

1. **Ready-to-Order (RTO) Materials** - A hierarchical tree table displaying materials available for stock transfer orders
2. **Stock Transfer Orders (STO)** - A responsive table showing created stock transfer orders

## Features

### Main Features
- ✅ **Dual Table Interface** - Switch between RTO and STO tables via dropdown selector
- ✅ **Tree Table for RTO** - Hierarchical display with expand/collapse functionality
- ✅ **Responsive Table for STO** - Mobile-friendly responsive design
- ✅ **Advanced Filtering** - Comprehensive filter panels for both tables
- ✅ **Export Functionality** - Export data to Excel for both tables
- ✅ **Selection Management** - Multi-select capabilities with selection counters
- ✅ **Modern UI** - Clean, professional interface with SAP Fiori design principles

### RTO Table Features
- Hierarchical tree structure with Brand → Season → Material levels
- Expand/Collapse all functionality
- Selection filters: Brand, Plant, Season, Storage Location, Gender, Colour, Class, COO
- Multi-selection with visual feedback
- Export to Excel with hierarchical data preservation
- Column sorting and filtering

### STO Table Features  
- Responsive design for mobile and desktop
- Selection filters: Brand, Material, Supplier, Receiving Plant, Storage Location, PO Type, Purchasing Org, Season
- Item selection and details view
- Export to Excel functionality
- Pop-in columns for mobile view
- Growing table with pagination

## Technical Implementation

### Architecture
- **Framework**: SAP UI5 / OpenUI5
- **Pattern**: MVC (Model-View-Controller)
- **Data Source**: OData V2 service
- **Styling**: SAP Fiori design with custom CSS

### Key Components
- **View**: `StockTransferOrder.view.xml` - Main application view
- **Controller**: `StockTransferOrder.controller.js` - Business logic and event handling
- **Model**: OData model configured in `manifest.json`
- **i18n**: Internationalization support for text labels

### Dependencies
```json
{
  "sap.m": "Core mobile controls",
  "sap.ui.core": "Core UI5 functionality", 
  "sap.ui.table": "Tree table controls",
  "sap.ui.layout": "Layout controls",
  "sap.ui.export": "Excel export functionality",
  "sap.ui.comp": "Smart controls (future enhancement)"
}
```

## OData Entities

### PinnacleRTO Entity
```javascript
// Key fields for tree structure
HierarchyLevel: Integer    // Tree level (0=Brand, 1=Season, 2=Material)
NodeId: String            // Unique node identifier
ParentNodeId: String      // Parent node reference
DrillState: String        // expanded/collapsed/leaf

// Business fields
Brand: String             // Material brand (Required filter)
Plant: String             // Manufacturing plant
Season: String            // Season code
VariantMaterial: String   // Material variant code
MaterialDescription: String // Material description
StorageLocation: String   // Storage location
Colour: String           // Material colour
ColorSize: String        // Size specification
Gender: String           // Target gender
Class: String            // Material class/type
COO: String             // Country of origin
```

### PinnacleSTO Entity
```javascript
// STO identification
StockTransferOrderNo: String     // STO number
StockTransferOrderItemNo: String // STO item number

// Material information  
Material: String                 // Material code
MaterialDescription: String      // Material description
Brand: String                   // Material brand (Required filter)

// Location and supplier
Supplier: String                // Supplier code
ReceivingPlant: String         // Destination plant
StorageLocation: String        // Storage location

// Order details
POType: String                 // Purchase order type
PurOrg: String                // Purchasing organization
Season: String                // Season
Colour: String               // Material colour
Class: String                // Material class
COO: String                  // Country of origin
CreatedBy: String            // Order creator
```

## User Interface

### Table Selection
Users can switch between tables using the dropdown selector:
- **Ready-to-Order (RTO)** - Default selection, shows material hierarchy
- **Stock Transfer Orders (STO)** - Shows created orders

### Filter Panels
Each table has a dedicated filter panel with relevant fields:

**RTO Filters:**
- Brand, Plant, Season, Storage Location
- Gender, Colour, Class, Country of Origin

**STO Filters:**  
- Brand, Material, Supplier, Receiving Plant
- Storage Location, PO Type, Purchasing Org, Season

### Action Buttons
- **Apply Filters** - Apply current filter criteria
- **Clear Filters** - Reset all filters
- **Export to Excel** - Download data as Excel file
- **Table Settings** - Configure table display (future enhancement)
- **Get Selected** - Show selected items summary

## Usage Instructions

### Getting Started
1. **Open Application** - Launch the Pinnacle Stock Report
2. **Select Table** - Choose between RTO or STO from dropdown
3. **Apply Filters** - Use filter panel to narrow down data
4. **View Data** - Interact with the table (expand/collapse, select items)
5. **Export Data** - Use export button to download results

### Working with RTO Table
1. **View Hierarchy** - Expand/collapse nodes to navigate the material hierarchy
2. **Select Materials** - Use checkboxes to select specific materials
3. **Filter Data** - Apply brand, plant, season, or other filters
4. **Export Selection** - Export filtered or selected data to Excel

### Working with STO Table
1. **Browse Orders** - Scroll through stock transfer orders
2. **Filter Orders** - Use filter panel to find specific orders
3. **Select Items** - Multi-select orders for bulk operations
4. **View Details** - Click items to view detailed information

## Data Flow

### RTO Data Flow
```
OData Service → PinnacleRTO EntitySet → Tree Binding → TreeTable → User Interface
                     ↓
Filter Panel → Filter Array → Binding.filter() → Filtered Results
                     ↓
Selection → Selected Indices → Context Objects → Export/Actions
```

### STO Data Flow  
```
OData Service → PinnacleSTO EntitySet → List Binding → Table → User Interface
                     ↓
Filter Panel → Filter Array → Binding.filter() → Filtered Results
                     ↓
Selection → Selected Items → Context Objects → Export/Actions
```

## Customization

### Adding New Filters
1. Add input field to filter form in view
2. Add corresponding property in `buildRTOFilters()` or `buildSTOFilters()`
3. Add clear logic in `onClearRTOFilters()` or `onClearSTOFilters()`
4. Add i18n labels for new filter

### Adding New Columns
1. Add column definition in table columns section
2. Add corresponding export column in `createRTOExportColumns()` or `createSTOExportColumns()`
3. Add i18n label for column header

### Styling Customization
- Modify `webapp/css/style.css` for visual customizations
- Use CSS classes like `.pinnacle-status-active` for business-specific styling
- Responsive breakpoints defined for mobile optimization

## Development Commands

```bash
# Install dependencies
npm install

# Start development server  
npm start

# Build for production
npm run build

# Run with local mock data
npm run start-mock

# Run tests
npm run unit-test
npm run int-test
```

## Browser Support
- ✅ Chrome 90+
- ✅ Firefox 88+  
- ✅ Safari 14+
- ✅ Edge 90+
- ✅ Mobile browsers (responsive design)

## Performance Considerations
- **Tree Table**: Uses UI5 tree binding with lazy loading
- **Growing Table**: Implements pagination for large datasets
- **Filtering**: Client-side filtering for better performance
- **Export**: Chunked processing for large exports

## Future Enhancements
- 🔄 Table personalization and variant management
- 🔄 Advanced search capabilities
- 🔄 Bulk operations on selected items
- 🔄 Real-time data refresh
- 🔄 Print functionality
- 🔄 Mobile app support

## Support
For technical support or feature requests, contact the development team.

---

**Version**: 1.0.0  
**Last Updated**: September 2025  
**Framework**: SAP UI5 1.120+
