sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/m/MessageBox",
    "sap/m/MessageToast",
    "sap/m/BusyDialog",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator",
    "sap/ui/export/Spreadsheet",
    "sap/ui/export/library",
    "sap/ui/core/routing/History",
    "sap/ui/model/json/JSONModel",
    "sap/ui/table/library",
    "sap/ui/table/Column",
    "sap/ui/table/TablePersoController",
    "sap/m/Label",
    "sap/m/Text"
], (Controller, MessageBox, MessageToast, BusyDialog, Filter, FilterOperator, Spreadsheet, exportLibrary, History, JSONModel, tableLibrary, Column, TablePersoController, Label, Text) => {
    "use strict";

    const EdmType = exportLibrary.EdmType;
    const SelectionMode = tableLibrary.SelectionMode;
    const VisibleRowCountMode = tableLibrary.VisibleRowCountMode;

    return Controller.extend("com.atg.ptp.stocktransorder.controller.StockTransferOrder", {
        
        onInit() {
            console.log("🚀 Pinnacle Stock Report controller initialized");
            
            // Get the main OData model
            this.oMainModel = this.getOwnerComponent().getModel();
            
            // Initialize flags to prevent infinite loops
            this._bInitialDataLoaded = false;
            this._bFilteringInProgress = false;
            
            // Initialize flags to prevent infinite loops
            this._bInitialDataLoaded = false;
            this._bFilteringInProgress = false;
            
            // Initialize view model for UI state
            this.oViewModel = new JSONModel({
                currentTable: "RTO",
                rtoSelectedCount: 0,
                stoSelectedCount: 0,
                isRTOVisible: true,
                isSTOVisible: false
            });
            this.getView().setModel(this.oViewModel, "viewModel");
            
            // Initialize auto-refresh functionality
            this._initializeAutoRefresh();
            
            // SmartFilterBar event handlers are configured in the XML view
            // SmartTable variant management is now handled automatically by SAPUI5
            
            // Initialize TreeTable with optimized loading
            this.initializeTreeTable();
            
            // Initialize GridTable for RTO materials
            this.initializeGridTable();
            
            // Create JSON model to track disabled rows (OData models don't support custom properties)
            this.oDisabledRowsModel = new JSONModel({
                disabledRows: {} // Format: { "rowIndex": true }
            });
            this.getView().setModel(this.oDisabledRowsModel, "disabledRows");
            console.log("✅ Disabled rows JSON model created successfully");
            
            // Note: Row selection handler is now attached in onBeforeRebindRTOTable
            // which is called automatically by SmartTable
            
            // Load initial data with performance optimization
            this.loadTreeData();
        },

        /**
         * Helper: Get the inner table from RTO SmartTable
         * Returns the actual sap.ui.table.Table instance for operations
         */
        _getRTOInnerTable() {
            const oSmartTable = this.byId("readyToOrderMaterialsTable");
            if (!oSmartTable) {
                return null;
            }
            
            // Check if it's a SmartTable
            if (oSmartTable.getMetadata && oSmartTable.getMetadata().getName() === "sap.ui.comp.smarttable.SmartTable") {
                return oSmartTable.getTable(); // Return inner table
            }
            
            // Otherwise it's already the table (fallback for old code)
            return oSmartTable;
        },

        debugSmartFilterBars() {
            console.log("🔍 Debugging SmartFilterBars...");
            
            const oRTOFilterBar = this.byId("rtoSmartFilterBar");
            if (oRTOFilterBar) {
                console.log("✅ RTO SmartFilterBar found:", oRTOFilterBar.getId());
                console.log("RTO EntitySet:", oRTOFilterBar.getEntitySet());
                console.log("RTO Basic Search:", oRTOFilterBar.getBasicSearchValue());
                console.log("RTO Filter Items Count:", oRTOFilterBar.getFilterItems().length);
            } else {
                console.error("❌ RTO SmartFilterBar not found");
            }
            
            const oSTOFilterBar = this.byId("stoSmartFilterBar");
            if (oSTOFilterBar) {
                console.log("✅ STO SmartFilterBar found:", oSTOFilterBar.getId());
                console.log("STO EntitySet:", oSTOFilterBar.getEntitySet());
                console.log("STO Basic Search:", oSTOFilterBar.getBasicSearchValue());
                console.log("STO Filter Items Count:", oSTOFilterBar.getFilterItems().length);
            } else {
                console.error("❌ STO SmartFilterBar not found");
            }
            
            // Check tables as well
            const oTreeTable = this.byId("pinnacleRTOTreeTable");
            const oSmartTable = this.byId("pinnacleSTOSmartTable");
            console.log("TreeTable found:", !!oTreeTable, oTreeTable?.getId());
            console.log("SmartTable found:", !!oSmartTable, oSmartTable?.getId());
        },

        /**
         * Diagnose model type and warn about row disable functionality issues
         */
        _diagnoseModelType() {
            console.log(`\\n\u2699\ufe0f ========== MODEL TYPE DIAGNOSTIC ==========`);
            
            try {
                const oTable = this.byId("materialVariantsTree");
                if (!oTable) {
                    console.error(`\u274c RTO Table not found!`);
                    return;
                }
                
                console.log(`\u2705 RTO Table found: ${oTable.getId()}`);
                
                const oBinding = oTable.getBinding("rows");
                if (!oBinding) {
                    console.warn(`\u26a0\ufe0f  No binding found yet (will be available after data loads)`);
                    return;
                }
                
                console.log(`\u2705 Table binding found`);
                
                // Check model type
                const oModel = this.getView().getModel();
                if (!oModel) {
                    console.error(`\u274c No model found on view!`);
                    return;
                }
                
                const sModelType = oModel.getMetadata().getName();
                console.log(`\ud83d\udcca Model Type: ${sModelType}`);
                
                // Critical check: Is this an OData model?
                if (sModelType.includes("OData")) {
                    console.error(`\\n\u274c\u274c\u274c CRITICAL ISSUE DETECTED \u274c\u274c\u274c`);
                    console.error(`The current model is an OData model: ${sModelType}`);
                    console.error(`OData models DO NOT support custom properties like '_disabled'`);
                    console.error(`\\n\ud83d\udd27 REQUIRED FIX:`);
                    console.error(`1. Create a separate JSON model to track disabled rows`);
                    console.error(`2. Store disabled row indices in the JSON model`);
                    console.error(`3. Check this JSON model in _isRowDisabled() method`);
                    console.error(`\\nExample:`);
                    console.error(`  // In onInit():`);
                    console.error(`  this.oDisabledRowsModel = new JSONModel({ disabledRows: {} });`);
                    console.error(`  this.getView().setModel(this.oDisabledRowsModel, "disabledRows");`);
                    console.error(`\\n  // In _disableTableRow():`);
                    console.error(`  this.oDisabledRowsModel.setProperty("/disabledRows/" + iRowIndex, true);`);
                    console.error(`\\n  // In _isRowDisabled():`);
                    console.error(`  return this.oDisabledRowsModel.getProperty("/disabledRows/" + iRowIndex) === true;`);
                    console.error(`\\nWithout this fix, you will see: "Assertion failed: _disabled is not a valid property path"`);
                    console.error(`========================================\\n`);
                } else {
                    console.log(`\u2705 Model type is compatible with custom properties`);
                }
                
            } catch (error) {
                console.error(`\u274c Error in model diagnostic:`, error);
            }
        },

        /**
         * Load initial data for the default table (RTO)
         */
        loadInitialData() {
            console.log("Loading initial RTO data...");
            
            const oTreeTable = this.byId("materialVariantsTree");
            if (oTreeTable) {
                const oBinding = oTreeTable.getBinding("rows");
                if (oBinding) {
                    oBinding.attachDataReceived(this.onRTODataReceived.bind(this));
                    oBinding.attachDataRequested(this.onRTODataRequested.bind(this));
                }
            }
            
            MessageToast.show("Loading Ready-to-Order materials...");
        },

        /**
         * Handle RTO data received event
         */
        onRTODataReceived(oEvent) {
            console.log("RTO data received:", oEvent.getParameter("data"));
            MessageToast.show("RTO data loaded successfully");
        },

        /**
         * Handle RTO data requested event
         */
        onRTODataRequested() {
            console.log("RTO data requested");
        },

        /**
         * Handle RTO search from SmartFilterBar
         */
        onRTOSearch(oEvent) {
            console.log("RTO Search triggered");
            
            const oRTOFilterBar = this.byId("rtoSmartFilterBar");
            if (!oRTOFilterBar) {
                console.error("RTO Smart Filter Bar not found");
                MessageToast.show("RTO filter bar not available");
                return;
            }

            // Validate mandatory fields
            if (typeof oRTOFilterBar.validateMandatoryFields === 'function') {
                if (!oRTOFilterBar.validateMandatoryFields()) {
                    MessageBox.error("Please fill in all mandatory fields before searching.");
                    return;
                }
            }
            
            // Get filters from SmartFilterBar
            const aFilters = oRTOFilterBar.getFilters();
            
            console.log(`Applying ${aFilters.length} filters to RTO table`);
            
            // Get inner table from SmartTable
            const oTable = this._getRTOInnerTable();
            if (!oTable) {
                console.warn("⚠️ RTO table not ready yet - SmartTable will handle filtering automatically");
                return;
            }
            
            // Grid Table uses "rows" binding, not "items"
            let oBinding = oTable.getBinding("rows");
            
            if (!oBinding) {
                console.error("Table rows binding not available");
                MessageToast.show("Table binding not available");
                return;
            }
            
            // Apply filters
            try {
                oBinding.filter(aFilters, "Application");
                MessageToast.show(`Applied ${aFilters.length} filters to ReadyToOrderMaterials table`);
                
                // Refresh binding
                setTimeout(() => {
                    oBinding.refresh(true);
                }, 100);
                
            } catch (error) {
                console.error("Error applying filters:", error);
                MessageToast.show("Error applying filters: " + error.message);
            }
        },

        /**
         * Handle RTO filter reset from SmartFilterBar
         */
        onRTOResetFilters() {
            console.log("RTO Reset Filters triggered");
            
            // Get inner table from SmartTable
            const oTable = this._getRTOInnerTable();
            if (oTable) {
                const oBinding = oTable.getBinding("rows");
                if (oBinding) {
                    oBinding.filter([]);
                    oBinding.refresh();
                    console.log("✅ RTO filters reset");
                    MessageToast.show("RTO filters cleared");
                }
            }
        },

        /**
         * Handle RTO table selection change (GridTable MultiToggle mode)
         */
        onRTOSelectionChange(oEvent) {
            console.warn("\n🚨🚨🚨 onRTOSelectionChange CALLED! 🚨🚨🚨");
            
            const oTable = oEvent.getSource();
            const iRowIndex = oEvent.getParameter("rowIndex");
            const bSelected = oEvent.getParameter("selected");
            
            console.log(`\n========== RTO SELECTION CHANGE ==========`);
            console.log(`📍 Row Index: ${iRowIndex}`);
            console.log(`📍 Selected: ${bSelected}`);
            
            // Get row data and show details
            if (iRowIndex !== undefined) {
                const oBinding = oTable.getBinding("rows");
                const aContexts = oBinding.getContexts();
                const oContext = aContexts[iRowIndex];
                if (oContext) {
                    const oRowData = oContext.getObject();
                    console.log(`📍 Row Details:`);
                    console.log(`   Generic Material: ${oRowData.GenericMaterial || 'N/A'}`);
                    console.log(`   Variant Material: ${oRowData.VariantMaterial || 'N/A'}`);
                    console.log(`   Color: ${oRowData.Colour || '(empty)'}`);
                    console.log(`   Size: ${oRowData.ColorSize || 'N/A'}`);
                    console.log(`   Supplier Plant: ${oRowData.SupplierPlant || 'N/A'}`);
                    console.log(`   Receiving Plant: ${oRowData.ReceivingPlant || 'N/A'}`);
                }
            }
            
            console.log(`📍 Current total selections: ${oTable.getSelectedIndices().length}`);
            
            // Prevent selection of disabled rows
            if (bSelected && iRowIndex !== undefined) {
                if (this._isRowDisabled(oTable, iRowIndex)) {
                    console.warn(`🚫 Row ${iRowIndex} is DISABLED - preventing selection`);
                    // Immediately prevent the selection
                    oTable.removeSelectionInterval(iRowIndex, iRowIndex);
                    MessageToast.show("Cannot select this row. Another size variant of the same Supplier Plant, Receiver Plant, Generic Material, and Color is already selected.");
                    return;
                }
            }
            
            // Process the selection change with proper logic
            this._processSelectionChange(oTable);
            
            // Re-apply visual styling after selection change
            this._applyRowStyling(oTable);
        },

        /**
         * Process selection changes and apply color-plant-size logic
         */
        _processSelectionChange(oTable) {
            // Get current selection state
            const aSelectedIndices = oTable.getSelectedIndices();
            const iSelectedCount = aSelectedIndices.length;
            
            console.log(`\n🔄 PROCESSING SELECTION CHANGE`);
            console.log(`📊 Total items selected: ${iSelectedCount}`);
            console.log(`📊 Selected row indices: [${aSelectedIndices.join(', ')}]`);
            
            // Show details of all selected rows
            if (iSelectedCount > 0) {
                console.log(`\n📋 SELECTED ROWS DETAILS:`);
                const oBinding = oTable.getBinding("rows");
                const aContexts = oBinding.getContexts();
                aSelectedIndices.forEach((iIndex, idx) => {
                    const oContext = aContexts[iIndex];
                    if (oContext) {
                        const oRowData = oContext.getObject();
                        console.log(`\n  ✓ Selected Row ${idx + 1} (Index: ${iIndex}):`);
                        console.log(`    Generic Material: ${oRowData.GenericMaterial || 'N/A'}`);
                        console.log(`    Variant Material: ${oRowData.VariantMaterial || 'N/A'}`);
                        console.log(`    Color: ${oRowData.Colour || '(empty)'}`);
                        console.log(`    Size: ${oRowData.ColorSize || 'N/A'}`);
                        console.log(`    Supplier Plant: ${oRowData.SupplierPlant || 'N/A'}`);
                        console.log(`    Receiving Plant: ${oRowData.ReceivingPlant || 'N/A'}`);
                    }
                });
            }
            
            // Reset all row states first
            console.log(`\n🔄 Step 1: Resetting all rows to enabled state...`);
            this._resetAllRowSelectability(oTable);
            
            // Apply color-plant-size selection logic
            this._handleColorPlantSizeSelection(oTable, aSelectedIndices);
            
            // Update view model with selected count
            this.oViewModel.setProperty("/rtoSelectedCount", iSelectedCount);
            
            // Show user feedback
            if (iSelectedCount > 0) {
                MessageToast.show(`${iSelectedCount} materials selected`);
            }
        },

        /**
         * Check if a specific row is disabled
         */
        _isRowDisabled(oTable, iRowIndex) {
            try {
                // Check JSON model for disabled state
                const sKey = String(iRowIndex);
                const bIsDisabled = this.oDisabledRowsModel.getProperty("/disabledRows/" + sKey) === true;
                
                console.log(`🔍 Row ${iRowIndex} disabled status from JSON model: ${bIsDisabled ? 'DISABLED ❌' : 'ENABLED ✅'}`);
                
                return bIsDisabled;
            } catch (error) {
                console.error(`❌ Error in _isRowDisabled for row ${iRowIndex}:`, error);
                return false;
            }
        },

        /**
         * Apply visual styling to disabled rows
         */
        _applyRowStyling(oTable) {
            try {
                console.log("\n🎨 Applying visual styling to disabled rows...");
                
                const aRows = oTable.getRows();
                const oDisabledRows = this.oDisabledRowsModel.getProperty("/disabledRows") || {};
                
                console.log(`   📊 Disabled rows in JSON model: ${JSON.stringify(oDisabledRows)}`);
                
                aRows.forEach((oRow) => {
                    const iAbsoluteRowIndex = oRow.getIndex();
                    const sKey = `${iAbsoluteRowIndex}`;
                    const bDisabled = oDisabledRows[sKey] === true;
                    
                    console.log(`   🔍 Row ${iAbsoluteRowIndex}: JSON value = ${oDisabledRows[sKey]}, bDisabled = ${bDisabled}`);
                    
                    const oDomRef = oRow.getDomRef();
                    if (oDomRef) {
                        if (bDisabled) {
                            oDomRef.style.opacity = "0.4";
                            oDomRef.style.pointerEvents = "none";
                            oDomRef.style.backgroundColor = "#f5f5f5";
                            console.log(`   🎨 Row ${iAbsoluteRowIndex}: Applied DISABLED styling`);
                        } else {
                            oDomRef.style.opacity = "1";
                            oDomRef.style.pointerEvents = "auto";
                            oDomRef.style.backgroundColor = "";
                            console.log(`   ✨ Row ${iAbsoluteRowIndex}: Applied ENABLED styling (removed disabled)`);
                        }
                    }
                });
                
                console.log("✅ Visual styling applied");
            } catch (error) {
                console.error("❌ Error applying row styling:", error);
            }
        },

        /**
         * Handle table rows updated event - refresh styling after virtualization/scrolling
         */
        _onRTORowsUpdated() {
            console.log("🔄 RTO table rows updated - refreshing disabled row styling");
            
            // Multiple timeouts to ensure DOM is fully ready and styled
            const oTable = this._getRTOInnerTable();
            if (!oTable) return;
            
            // First cleanup - immediate
            setTimeout(() => {
                this._forceCleanAllVisibleRows(oTable);
            }, 10);
            
            // Then apply correct styling - after DOM settles
            setTimeout(() => {
                this._applyCorrectStylingToVisibleRows(oTable);
            }, 100);
        },

        /**
         * Force clean all visible rows - aggressive cleanup
         */
        _forceCleanAllVisibleRows(oTable) {
            const aVisibleRows = oTable.getRows();
            console.log(`   🧹 Force cleaning ${aVisibleRows.length} visible rows`);
            
            aVisibleRows.forEach((oRow, iVisibleIndex) => {
                if (oRow && oRow.getDomRef()) {
                    this._cleanRowState(oRow);
                }
            });
        },

        /**
         * Apply correct styling to visible rows based on JSON model
         */
        _applyCorrectStylingToVisibleRows(oTable) {
            // Get currently disabled rows from JSON model
            const oDisabledRows = this.oDisabledRowsModel.getProperty("/disabledRows") || {};
            const aDisabledIndices = Object.keys(oDisabledRows).filter(key => oDisabledRows[key]);
            
            console.log(`   🔍 Found ${aDisabledIndices.length} disabled rows to refresh:`, aDisabledIndices);
            
            // Get visible rows and refresh their styling
            const aVisibleRows = oTable.getRows();
            const iFirstVisibleRow = oTable.getFirstVisibleRow();
            
            aVisibleRows.forEach((oRow, iVisibleIndex) => {
                if (!oRow || !oRow.getDomRef()) return;
                
                const iAbsoluteRowIndex = iFirstVisibleRow + iVisibleIndex;
                const bShouldBeDisabled = aDisabledIndices.includes(iAbsoluteRowIndex.toString());
                
                // Apply correct styling based on current state
                if (bShouldBeDisabled) {
                    console.log(`   🔴 Applying disabled styling for row ${iAbsoluteRowIndex}`);
                    this._applyRowDisabledState(oRow, true);
                } else {
                    console.log(`   🟢 Ensuring enabled styling for row ${iAbsoluteRowIndex}`);
                    // Ensure it's definitely clean and enabled
                    this._applyRowDisabledState(oRow, false);
                }
            });
            
            console.log("✅ RTO row styling refreshed after virtualization");
        },

        /**
         * Handle color-plant-size selection logic
         * When one size variant of a SupplierPlant/ReceiverPlant/GenericMaterial/Color combination is selected,
         * disable other sizes of the same SupplierPlant/ReceiverPlant/GenericMaterial/Color combination
         * When a selection is removed, re-enable the corresponding rows
         */
        _handleColorPlantSizeSelection(oTable, aSelectedIndices) {
            try {
                const oBinding = oTable.getBinding("rows");
                if (!oBinding) {
                    console.error(`❌ _handleColorPlantSizeSelection: No binding found for table`);
                    return;
                }
                
                const aContexts = oBinding.getContexts();
                if (!aContexts || aContexts.length === 0) {
                    console.warn(`⚠️  _handleColorPlantSizeSelection: No contexts available yet (data may still be loading)`);
                    return;
                }
                
                console.log(`\n🔄 Step 2: Applying SupplierPlant-ReceiverPlant-GenericMaterial-Color logic`);
                console.log(`📊 Total rows in table: ${aContexts.length}`);
                console.log(`📊 Total selected rows to process: ${aSelectedIndices.length}`);
                
                // Validate that we have data
                if (aContexts.length === 0) {
                    console.error(`❌ No data rows available to process!`);
                    return;
                }
            
            // Build comprehensive mapping of all SupplierPlant-ReceiverPlant-GenericMaterial-Color combinations
            const mAllCombinations = {};
            
            // First pass: catalog all rows by SupplierPlant-ReceiverPlant-GenericMaterial-Color combination
            console.log(`\n📋 Phase 1: Cataloging all rows by combination...`);
            let rowsWithMissingData = 0;
            
            aContexts.forEach((oContext, iIndex) => {
                const oRowData = oContext.getObject();
                
                // Validate row data
                if (!oRowData) {
                    console.error(`❌ Row ${iIndex}: No data object found!`);
                    rowsWithMissingData++;
                    return;
                }
                
                // Check for required fields
                if (!oRowData.SupplierPlant || !oRowData.ReceivingPlant || !oRowData.GenericMaterial) {
                    console.warn(`⚠️  Row ${iIndex}: Missing required fields:`);
                    console.warn(`   SupplierPlant: ${oRowData.SupplierPlant || 'MISSING'}`);
                    console.warn(`   ReceivingPlant: ${oRowData.ReceivingPlant || 'MISSING'}`);
                    console.warn(`   GenericMaterial: ${oRowData.GenericMaterial || 'MISSING'}`);
                    rowsWithMissingData++;
                }
                
                // Key format: SupplierPlant_ReceiverPlant_GenericMaterial_Color
                const sKey = `${oRowData.SupplierPlant}_${oRowData.ReceivingPlant}_${oRowData.GenericMaterial}_${oRowData.Colour}`;
                
                if (!mAllCombinations[sKey]) {
                    mAllCombinations[sKey] = {
                        selectedIndices: [],
                        allIndices: [],
                        rowDetails: [],
                        supplierPlant: oRowData.SupplierPlant,
                        receiverPlant: oRowData.ReceivingPlant,
                        genericMaterial: oRowData.GenericMaterial,
                        color: oRowData.Colour
                    };
                }
                mAllCombinations[sKey].allIndices.push(iIndex);
                mAllCombinations[sKey].rowDetails.push({
                    index: iIndex,
                    genericMaterial: oRowData.GenericMaterial,
                    variantMaterial: oRowData.VariantMaterial,
                    color: oRowData.Colour,
                    size: oRowData.ColorSize,
                    supplierPlant: oRowData.SupplierPlant,
                    receivingPlant: oRowData.ReceivingPlant
                });
            });
            
            if (rowsWithMissingData > 0) {
                console.error(`❌ Found ${rowsWithMissingData} rows with missing data!`);
            }
            
            console.log(`✅ Found ${Object.keys(mAllCombinations).length} unique combinations`);
            
            // Second pass: identify which combinations have selections
            console.log(`\n📋 Phase 2: Identifying which combinations have selections...`);
            aSelectedIndices.forEach(iIndex => {
                // Use getContextByIndex to support indices beyond currently loaded contexts
                const oContext = oBinding.getContextByIndex(iIndex);
                if (oContext) {
                    const oRowData = oContext.getObject();
                    const sKey = `${oRowData.SupplierPlant}_${oRowData.ReceivingPlant}_${oRowData.GenericMaterial}_${oRowData.Colour}`;
                    
                    // If combination doesn't exist, create it (for rows beyond initial load)
                    if (!mAllCombinations[sKey]) {
                        console.log(`  ⚠️  Creating new combination for selected row ${iIndex}: ${sKey}`);
                        mAllCombinations[sKey] = {
                            selectedIndices: [],
                            allIndices: [],
                            rowDetails: [],
                            supplierPlant: oRowData.SupplierPlant,
                            receiverPlant: oRowData.ReceivingPlant,
                            genericMaterial: oRowData.GenericMaterial,
                            color: oRowData.Colour
                        };
                    }
                    
                    mAllCombinations[sKey].selectedIndices.push(iIndex);
                    
                    // Add to allIndices if not already there
                    if (!mAllCombinations[sKey].allIndices.includes(iIndex)) {
                        mAllCombinations[sKey].allIndices.push(iIndex);
                        mAllCombinations[sKey].rowDetails.push({
                            index: iIndex,
                            genericMaterial: oRowData.GenericMaterial,
                            variantMaterial: oRowData.VariantMaterial,
                            color: oRowData.Colour,
                            size: oRowData.ColorSize,
                            supplierPlant: oRowData.SupplierPlant,
                            receivingPlant: oRowData.ReceivingPlant
                        });
                    }
                    
                    console.log(`  ✓ Row ${iIndex} belongs to combination: ${sKey}`);
                    console.log(`    Generic: ${oRowData.GenericMaterial}, Color: ${oRowData.Colour || '(empty)'}, Size: ${oRowData.ColorSize}`);
                } else {
                    console.error(`  ❌ Could not get context for selected row ${iIndex}`);
                }
            });
            
            // Apply logic to each SupplierPlant-ReceiverPlant-GenericMaterial-Color combination
            console.log(`\n📋 Phase 3: Applying enable/disable logic to each combination...`);
            let iCombinationIndex = 1;
            Object.keys(mAllCombinations).forEach(sKey => {
                const oCombination = mAllCombinations[sKey];
                
                console.log(`\n  🔹 Combination ${iCombinationIndex}: ${sKey}`);
                console.log(`     Supplier Plant: ${oCombination.supplierPlant}`);
                console.log(`     Receiver Plant: ${oCombination.receiverPlant}`);
                console.log(`     Generic Material: ${oCombination.genericMaterial}`);
                console.log(`     Color: ${oCombination.color || '(empty)'}`);
                console.log(`     Total rows in this combination: ${oCombination.allIndices.length}`);
                console.log(`     Selected rows: ${oCombination.selectedIndices.length}`);
                
                // Show all rows in this combination
                console.log(`\n     📦 All size variants in this combination:`);
                oCombination.rowDetails.forEach((detail, idx) => {
                    const isSelected = oCombination.selectedIndices.includes(detail.index);
                    const marker = isSelected ? '✓ SELECTED' : '         ';
                    console.log(`       ${marker} Row ${detail.index}:`);
                    console.log(`          Generic Material: ${detail.genericMaterial || 'N/A'}`);
                    console.log(`          Variant Material: ${detail.variantMaterial || 'N/A'}`);
                    console.log(`          Color: ${detail.color || '(empty)'}`);
                    console.log(`          Size: ${detail.size || 'N/A'}`);
                    console.log(`          Supplier Plant: ${detail.supplierPlant || 'N/A'}`);
                    console.log(`          Receiving Plant: ${detail.receivingPlant || 'N/A'}`);
                });
                
                console.log(``);
                if (oCombination.selectedIndices.length > 0) {
                    // This combination has selections - search ALL rows in binding and disable matching ones
                    console.log(`     ⚠️  Action: Finding and disabling other size variants (has ${oCombination.selectedIndices.length} selection(s))`);
                    
                    const iLength = oBinding.getLength();
                    console.log(`     🔍 Searching through ${iLength} total rows in binding...`);
                    
                    let disabledCount = 0;
                    // Search through ALL rows to find matching combinations
                    for (let i = 0; i < iLength; i++) {
                        const oCtx = oBinding.getContextByIndex(i);
                        if (oCtx) {
                            const oData = oCtx.getObject();
                            const sRowKey = `${oData.SupplierPlant}_${oData.ReceivingPlant}_${oData.GenericMaterial}_${oData.Colour}`;
                            
                            if (sRowKey === sKey) {
                                // This row belongs to the combination with a selection
                                if (!oCombination.selectedIndices.includes(i)) {
                                    console.log(`       🚫 Disabling row ${i} (Size: ${oData.ColorSize || 'N/A'})`);
                                    this._disableTableRow(oTable, i);
                                    disabledCount++;
                                } else {
                                    console.log(`       ✅ Row ${i} is SELECTED - keeping enabled (Size: ${oData.ColorSize || 'N/A'})`);
                                }
                            }
                        }
                    }
                    console.log(`     📊 Result: Disabled ${disabledCount} unselected size variants`);
                } else {
                    // This combination has no selections - ensure all rows are enabled
                    console.log(`     ✅ Action: Enabling all size variants (no selections)`);
                    oCombination.allIndices.forEach(iIndex => {
                        console.log(`       ✓ Enabling row ${iIndex}`);
                        this._enableTableRow(oTable, iIndex);
                    });
                }
                iCombinationIndex++;
            });
            
            console.log(`\n✅ SupplierPlant-ReceiverPlant-GenericMaterial-Color logic completed`);
            console.log("   📊 JSON model at END of logic:", JSON.stringify(this.oDisabledRowsModel.getProperty("/disabledRows")));
            console.log(`========================================\n`);
            
            } catch (error) {
                console.error(`\n❌❌❌ CRITICAL ERROR in _handleColorPlantSizeSelection ❌❌❌`);
                console.error(`Error message: ${error.message}`);
                console.error(`Error stack:`, error.stack);
                console.error(`This error prevented the row disable logic from working!`);
                console.error(`========================================\n`);
            }
        },

        /**
         * Reset all row selectability to enabled state
         */
        _resetAllRowSelectability(oTable) {
            console.log("�🚨🚨 NEW CODE EXECUTING - CACHE CLEARED 🚨🚨🚨");
            console.log("�🔄 Resetting ALL rows by clearing JSON model...");
            
            // Get current disabled rows
            const oCurrentDisabled = this.oDisabledRowsModel.getProperty("/disabledRows") || {};
            console.log("   📊 BEFORE clear:", JSON.stringify(oCurrentDisabled));
            
            // CRITICAL FIX: Explicitly remove each disabled row property
            // (SAPUI5 JSON model setData/setProperty doesn't reliably clear existing properties)
            const aDisabledIndices = Object.keys(oCurrentDisabled);
            console.log(`   🔍 Found ${aDisabledIndices.length} disabled rows to clear:`, aDisabledIndices);
            
            aDisabledIndices.forEach(sIndex => {
                console.log(`   🗑️ Clearing row ${sIndex}...`);
                this.oDisabledRowsModel.setProperty("/disabledRows/" + sIndex, undefined);
                console.log(`   ✅ Row ${sIndex} cleared`);
            });
            
            console.log("   📊 AFTER clear:", JSON.stringify(this.oDisabledRowsModel.getProperty("/disabledRows")));
            console.log("✅ JSON model cleared - all rows now enabled");
            
            // Refresh visual states for all visible rows
            this._refreshAllVisibleRowStates(oTable);
        },

        /**
         * Disable a specific table row
         */
        _disableTableRow(oTable, iRowIndex) {
            try {
                console.log(`🔴 Disabling row ${iRowIndex} using JSON model`);
                
                // Use JSON model to mark row as disabled
                const sKey = String(iRowIndex);
                this.oDisabledRowsModel.setProperty("/disabledRows/" + sKey, true);
                console.log(`   ✅ Row ${iRowIndex} marked as disabled in JSON model`);
                
                // Apply visual styling
                this._updateRowVisualState(oTable, iRowIndex, true);
                
            } catch (error) {
                console.error(`❌ CRITICAL ERROR in _disableTableRow for row ${iRowIndex}:`, error);
            }
        },

        /**
         * Enable a specific table row
         */
        _enableTableRow(oTable, iRowIndex) {
            try {
                console.log(`🟢 Enabling row ${iRowIndex} using JSON model`);
                
                // CRITICAL FIX: Remove the property entirely by deleting it from the path
                // Don't get/set the whole object - just delete the specific property
                const sKey = String(iRowIndex);
                const sPath = "/disabledRows/" + sKey;
                
                // Check if it exists first
                const currentValue = this.oDisabledRowsModel.getProperty(sPath);
                if (currentValue !== undefined) {
                    // Use setProperty with undefined to remove it
                    this.oDisabledRowsModel.setProperty(sPath, undefined);
                    console.log(`   ✅ Row ${iRowIndex} removed from disabled list (was: ${currentValue})`);
                } else {
                    console.log(`   ℹ️  Row ${iRowIndex} was already not in disabled list`);
                }
                
                // Remove visual styling
                this._updateRowVisualState(oTable, iRowIndex, false);
                
            } catch (error) {
                console.error(`❌ CRITICAL ERROR in _enableTableRow for row ${iRowIndex}:`, error);
            }
        },

        /**
         * Update visual state of a table row
         */
        _updateRowVisualState(oTable, iRowIndex, bDisabled) {
            // For GridTable with virtualization, we need to refresh all visible rows
            // because DOM elements are reused when scrolling
            setTimeout(() => {
                this._refreshAllVisibleRowStates(oTable);
            }, 50);
        },

        /**
         * Refresh visual states for all currently visible rows based on JSON model
         */
        _refreshAllVisibleRowStates(oTable) {
            const aRows = oTable.getRows();
            const iFirstVisibleRow = oTable.getFirstVisibleRow();
            
            aRows.forEach((oRow, iVisibleIndex) => {
                if (oRow && oRow.getDomRef()) {
                    // Calculate actual data index
                    const iDataIndex = iFirstVisibleRow + iVisibleIndex;
                    
                    // First, always clean the row state completely
                    this._cleanRowState(oRow);
                    
                    // Then check JSON model if this row should be disabled
                    const sKey = String(iDataIndex);
                    const bIsDisabled = this.oDisabledRowsModel.getProperty("/disabledRows/" + sKey) === true;
                    
                    if (bIsDisabled) {
                        this._applyRowDisabledState(oRow, true);
                    }
                }
            });
        },

        /**
         * Clean all disabled state styling from a row - AGGRESSIVE cleanup
         */
        _cleanRowState(oRow) {
            if (!oRow || !oRow.getDomRef()) return;
            
            const $row = oRow.$();
            const oDomRef = oRow.getDomRef();
            
            // 1. Remove ALL possible disabled CSS classes
            oRow.removeStyleClass("sapUiTableRowDisabled");
            $row.removeClass("pinnacle-row-disabled sapUiTableRowDisabled");
            
            // 2. Reset all inline styles that might persist
            oDomRef.style.opacity = "";
            oDomRef.style.pointerEvents = "";
            oDomRef.style.backgroundColor = "";
            oDomRef.style.color = "";
            
            // 3. Remove disabled class from row DOM element directly
            oDomRef.classList.remove("sapUiTableRowDisabled", "pinnacle-row-disabled");
            
            // 4. Clean all checkbox elements aggressively
            const aCheckboxSelectors = [
                '.sapUiTableRowSelectionCell input[type="checkbox"]',
                '.sapUiTableRowSelectionCell .sapUiCb input',
                '.sapUiTableRowSelectionCell .sapUiCb-Mark',
                '.sapUiTableRowSelectionCell [role="checkbox"]'
            ];
            
            aCheckboxSelectors.forEach(sSelector => {
                const $elements = $row.find(sSelector);
                $elements.each((index, element) => {
                    const $element = $(element);
                    // Remove disabled state
                    $element.prop('disabled', false);
                    $element.removeAttr('disabled');
                    // Remove all disabled classes
                    $element.removeClass('pinnacle-checkbox-disabled');
                    element.classList.remove('pinnacle-checkbox-disabled');
                    // Remove event handlers
                    $element.off('.pinnacleDisabled');
                    // Reset inline styles
                    element.style.opacity = "";
                    element.style.pointerEvents = "";
                });
            });
            
            // 5. Clean selection cell aggressively
            const $selectionCell = $row.find('.sapUiTableRowSelectionCell');
            $selectionCell.removeClass('sapUiTableRowSelectionDisabled');
            $selectionCell.off('.pinnacleDisabled');
            
            // Clean selection cell DOM directly
            const selectionCellDom = $selectionCell[0];
            if (selectionCellDom) {
                selectionCellDom.classList.remove('sapUiTableRowSelectionDisabled');
                selectionCellDom.style.opacity = "";
                selectionCellDom.style.pointerEvents = "";
                selectionCellDom.style.backgroundColor = "";
            }
            
            // 6. Force a repaint by toggling a harmless style
            oDomRef.style.transform = "translateZ(0)";
            setTimeout(() => {
                if (oDomRef.style) {
                    oDomRef.style.transform = "";
                }
            }, 1);
        },

        /**
         * Apply disabled state to a specific row
         */
        _applyRowDisabledState(oRow, bDisabled) {
            if (!oRow || !oRow.getDomRef()) return;
            
            const $row = oRow.$();
            
            if (bDisabled) {
                // Add visual styling
                oRow.addStyleClass("sapUiTableRowDisabled");
                $row.addClass("pinnacle-row-disabled");
                
                // Find and disable all possible checkbox elements
                const aCheckboxSelectors = [
                    '.sapUiTableRowSelectionCell input[type="checkbox"]',
                    '.sapUiTableRowSelectionCell .sapUiCb input',
                    '.sapUiTableRowSelectionCell .sapUiCb-Mark',
                    '.sapUiTableRowSelectionCell [role="checkbox"]'
                ];
                
                aCheckboxSelectors.forEach(sSelector => {
                    const $elements = $row.find(sSelector);
                    $elements.each((index, element) => {
                        const $element = $(element);
                        $element.prop('disabled', true);
                        $element.attr('disabled', 'disabled');
                        $element.addClass('pinnacle-checkbox-disabled');
                        
                        // Prevent all possible interactions
                        $element.off('.pinnacleDisabled').on('click.pinnacleDisabled mousedown.pinnacleDisabled mouseup.pinnacleDisabled', (e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            e.stopImmediatePropagation();
                            return false;
                        });
                    });
                });
                
                // Disable the entire selection cell with comprehensive prevention
                const $selectionCell = $row.find('.sapUiTableRowSelectionCell');
                $selectionCell.addClass('sapUiTableRowSelectionDisabled');
                $selectionCell.off('.pinnacleDisabled').on('click.pinnacleDisabled mousedown.pinnacleDisabled mouseup.pinnacleDisabled', (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    e.stopImmediatePropagation();
                    MessageToast.show("Cannot select this row. Another size variant of the same color and plant is already selected.");
                    return false;
                });
                
            } else {
                // Remove visual styling
                oRow.removeStyleClass("sapUiTableRowDisabled");
                $row.removeClass("pinnacle-row-disabled");
                
                // Enable all checkbox elements
                const aCheckboxSelectors = [
                    '.sapUiTableRowSelectionCell input[type="checkbox"]',
                    '.sapUiTableRowSelectionCell .sapUiCb input',
                    '.sapUiTableRowSelectionCell .sapUiCb-Mark',
                    '.sapUiTableRowSelectionCell [role="checkbox"]'
                ];
                
                aCheckboxSelectors.forEach(sSelector => {
                    const $elements = $row.find(sSelector);
                    $elements.each((index, element) => {
                        const $element = $(element);
                        $element.prop('disabled', false);
                        $element.removeAttr('disabled');
                        $element.removeClass('pinnacle-checkbox-disabled');
                        
                        // Remove event prevention
                        $element.off('.pinnacleDisabled');
                    });
                });
                
                // Enable the selection cell
                const $selectionCell = $row.find('.sapUiTableRowSelectionCell');
                $selectionCell.removeClass('sapUiTableRowSelectionDisabled');
                $selectionCell.off('.pinnacleDisabled');
            }
        },

        /**
         * Handle RTO item press (for item details)
         */
        onRTOItemPress(oEvent) {
            const oItem = oEvent.getSource();
            const oContext = oItem.getBindingContext();
            const oData = oContext.getObject();
            
            const sMessage = `Material: ${oData.VariantMaterial || oData.GenericMaterial}\n` +
                           `Description: ${oData.MaterialDescription}\n` +
                           `Brand: ${oData.Brand}\n` +
                           `Plant: ${oData.ReceivingPlant}`;
            
            MessageBox.information(sMessage, {
                title: "Material Details",
                styleClass: "sapUiSizeCompact"
            });
        },

        /**
         * Handle IconTabBar selection (replaces onTableSelectionChange)
         */
        onTabSelect(oEvent) {
            console.log("Tab selection changed");
            
            const oIconTabBar = oEvent.getSource();
            const sSelectedKey = oEvent.getParameter("key");
            
            console.log("Selected tab key:", sSelectedKey);
            
            if (sSelectedKey) {
                this.oViewModel.setProperty("/currentTable", sSelectedKey);
                
                if (sSelectedKey === "RTO") {
                    console.log("Switched to RTO tab");
                    this.showRTOTable();
                } else if (sSelectedKey === "STO") {
                    console.log("Switched to STO tab");
                    this.showSTOTable();
                } else {
                    console.warn("Unknown tab key:", sSelectedKey);
                }
            }
        },

        /**
         * Show RTO table and hide STO table
         */
        showRTOTable() {
            console.log("Showing RTO view");
            this.oViewModel.setProperty("/isRTOVisible", true);
            this.oViewModel.setProperty("/isSTOVisible", false);
            
            // IconTabBar handles visibility automatically, no need for manual panel control
            console.log("RTO filter bar and table now visible");
            
            
            MessageToast.show("Displaying Ready-to-Order table");
        },

        /**
         * Show STO table and hide RTO table
         */
        showSTOTable() {
            console.log("Showing STO view");
            this.oViewModel.setProperty("/isRTOVisible", false);
            this.oViewModel.setProperty("/isSTOVisible", true);
            
            // IconTabBar handles visibility automatically, no need for manual panel control
            console.log("STO filter bar and table now visible");
            
            // Load STO data if not already loaded
            this.loadSTOData();
            
            MessageToast.show("Displaying Stock Transfer Orders table");
        },



        /**
         * Load STO data when table is shown
         */
        loadSTOData() {
            console.log("Loading STO data...");
            
            const oSmartTable = this.byId("pinnacleSTOSmartTable");
            if (oSmartTable) {
                console.log("✅ STO SmartTable found:", oSmartTable.getId());
                
                // Debug STO SmartFilterBar when table is loaded
                setTimeout(() => {
                    this.debugSTOComponents();
                }, 500);
                
                oSmartTable.rebindTable();
                MessageToast.show("Loading Stock Transfer Orders...");
            } else {
                console.error("❌ STO SmartTable not found");
                MessageToast.show("STO table not available");
            }
        },

        /**
         * Debug STO specific components
         */
        debugSTOComponents() {
            console.log("🔍 Debugging STO Components...");
            
            const oSTOFilterBar = this.byId("stoSmartFilterBar");
            const oSmartTable = this.byId("pinnacleSTOSmartTable");
            
            if (oSTOFilterBar) {
                console.log("✅ STO SmartFilterBar found:", oSTOFilterBar.getId());
                console.log("STO EntitySet:", oSTOFilterBar.getEntitySet());
                console.log("STO Filter Items:", oSTOFilterBar.getFilterItems().length);
                
                // Check basic search - use correct property/method
                try {
                    const bBasicSearchEnabled = oSTOFilterBar.getBasicSearchValue !== undefined;
                    console.log("STO Basic Search available:", bBasicSearchEnabled);
                    if (bBasicSearchEnabled) {
                        console.log("STO Basic Search value:", oSTOFilterBar.getBasicSearchValue());
                    }
                } catch (e) {
                    console.log("STO Basic Search check failed:", e.message);
                }
                
                // Check if search event is attached
                const aEventListeners = oSTOFilterBar.mEventRegistry?.search || [];
                console.log("STO Search event listeners:", aEventListeners.length);
            } else {
                console.error("❌ STO SmartFilterBar not found - cannot filter");
            }
            
            if (oSmartTable) {
                const oInnerTable = oSmartTable.getTable();
                console.log("✅ STO SmartTable inner table:", oInnerTable?.getId());
                
                if (oInnerTable) {
                    const oBinding = oInnerTable.getBinding("items");
                    console.log("STO Table binding:", !!oBinding);
                    console.log("STO Binding path:", oBinding?.getPath());
                }
            }
        },



        /**
         * Handle STO search from SmartFilterBar
         */
        onSTOSearch(oEvent) {
            console.log("STO Search triggered");
            
            // Check if we're on the STO tab - don't execute if on RTO tab
            const oTableSelector = this.byId("tableSelector");
            if (oTableSelector && oTableSelector.getSelectedKey() !== "STO") {
                console.log("Ignoring STO search - not on STO tab");
                return;
            }
            
            const oSTOFilterBar = this.byId("stoSmartFilterBar");
            if (!oSTOFilterBar) {
                console.error("STO Smart Filter Bar not found");
                MessageToast.show("STO filter bar not available");
                return;
            }

            // Validate mandatory fields
            if (typeof oSTOFilterBar.validateMandatoryFields === 'function') {
                if (!oSTOFilterBar.validateMandatoryFields()) {
                    MessageBox.error("Please fill in all mandatory fields before searching.");
                    return;
                }
            }
            
            // Get filters from SmartFilterBar
            const aFilters = oSTOFilterBar.getFilters();
            
            console.log(`Applying ${aFilters.length} filters to STO table`);
            
            // Apply filters to SmartTable
            const oSmartTable = this.byId("pinnacleSTOSmartTable");
            if (!oSmartTable) {
                console.error("STO SmartTable not found");
                MessageToast.show("STO SmartTable not available");
                return;
            }
            
            // Apply filters using SmartTable rebindTable
            try {
                oSmartTable.rebindTable();
                
                // Show row count after data is actually loaded
                const oInnerTable = oSmartTable.getTable();
                if (oInnerTable) {
                    const oBinding = oInnerTable.getBinding("items");
                    if (oBinding) {
                        // Wait for data loading to complete
                        const fnDataReceived = () => {
                            const iRowCount = oBinding.getLength();
                            MessageToast.show(`Found ${iRowCount} STO records`);
                            oBinding.detachDataReceived(fnDataReceived);
                        };
                        
                        oBinding.attachDataReceived(fnDataReceived);
                        oBinding.filter(aFilters);
                    }
                }
                
            } catch (error) {
                console.error("Error applying STO filters:", error);
                MessageToast.show("Error applying STO filters: " + error.message);
            }
        },

        /**
         * Handle STO filter reset from SmartFilterBar
         */
        onSTOResetFilters() {
            const oSmartTable = this.byId("pinnacleSTOSmartTable");
            if (oSmartTable) {
                const oTable = oSmartTable.getTable();
                if (oTable) {
                    const oBinding = oTable.getBinding("items");
                    if (oBinding) {
                        oBinding.filter([]);
                        console.log("STO filters reset");
                        MessageToast.show("STO filters cleared");
                    }
                }
                oSmartTable.rebindTable();
            }
        },

        /* ===========================================
         * RTO TABLE METHODS
         * =========================================== */

        /**
         * Handle RTO table filter event
         */
        onRTOFilter(oEvent) {
            console.log("RTO filter event:", oEvent.getParameters());
            MessageToast.show("RTO table filtered");
        },

        /**
         * Clear all RTO filters
         */
        onClearRTOFilters() {
            // Clear SmartFilterBar
            const oRTOFilterBar = this.byId("rtoSmartFilterBar");
            if (oRTOFilterBar) {
                oRTOFilterBar.clear();
            }
            
            // Clear column filters in the TreeTable
            const oTreeTable = this.byId("materialVariantsTree");
            if (oTreeTable) {
                const aColumns = oTreeTable.getColumns();
                aColumns.forEach(function(oColumn) {
                    oColumn.filter("");
                });
            }
            
            // Clear level 2 node filters (show all nodes including empty parent nodes)
            this.clearLevel2NodeFilter();
            
            console.log("RTO filters cleared");
            MessageToast.show("RTO filters cleared - all nodes displayed");
        },

        /**
         * Expand all nodes in RTO tree
         */
        onExpandAllRTO() {
            const oTreeTable = this.byId("materialVariantsTree");
            if (oTreeTable) {
                oTreeTable.expandToLevel(10);
                MessageToast.show("All RTO nodes expanded");
            }
        },

        /**
         * Collapse all nodes in RTO tree
         */
        onCollapseAllRTO() {
            const oTreeTable = this.byId("materialVariantsTree");
            if (oTreeTable) {
                oTreeTable.collapseAll();
                MessageToast.show("All RTO nodes collapsed");
            }
        },

        /**
         * Handle RTO row selection change (TreeTable row selection)
         * Note: Main selection is via checkboxes, this is for informational purposes
         */
        onRTORowSelectionChange() {
            const oTreeTable = this.byId("materialVariantsTree");
            if (oTreeTable) {
                const aSelectedIndices = oTreeTable.getSelectedIndices();
                console.log(`RTO TreeTable rows selected: ${aSelectedIndices.length} (Note: Use checkboxes for STO creation)`);
                
                // The selection count in the view model is maintained by checkbox selections
                // not by TreeTable row selections, so we don't update it here
            }
        },

        /**
         * Get selected RTO materials from checkboxes
         */
        getSelectedLeafNodes() {
            console.log("🔍 Getting selected leaf nodes from checkboxes...");
            
            const oTreeTable = this.byId("materialVariantsTree");
            if (!oTreeTable) {
                console.error("❌ TreeTable not found");
                return [];
            }
            
            const oBinding = oTreeTable.getBinding("rows");
            if (!oBinding) {
                console.error("❌ TreeTable binding not found");
                return [];
            }
            
            const aSelectedMaterials = [];
            const aContexts = oBinding.getContexts();
            
            console.log(`📊 Checking ${aContexts.length} contexts for selected checkboxes...`);
            
            aContexts.forEach((oContext, index) => {
                if (oContext) {
                    const oData = oContext.getObject();
                    
                    // Check if this item is selected via checkbox
                    if (oData.Selected === true) {
                        // Verify it's a leaf node
                        const iLevel = parseInt(oData.HierarchyLevel);
                        const isLeaf = iLevel >= 3 || oData.DrillState === "leaf";
                        
                        if (isLeaf) {
                            aSelectedMaterials.push(oData);
                            console.log(`✅ Selected leaf node: ${oData.VariantMaterial || oData.GenericMaterial} (Level: ${oData.HierarchyLevel})`);
                        } else {
                            console.warn(`⚠️ Selected non-leaf node ignored: ${oData.VariantMaterial || oData.GenericMaterial} (Level: ${oData.HierarchyLevel})`);
                        }
                    }
                }
            });
            
            console.log(`📋 Found ${aSelectedMaterials.length} selected leaf nodes`);
            return aSelectedMaterials;
        },

        /**
         * Get selected RTO materials (updated to use checkbox selections)
         */
        onGetSelectedRTO() {
            const aSelectedData = this.getSelectedLeafNodes();
            
            if (aSelectedData.length === 0) {
                MessageToast.show("No RTO materials selected via checkboxes");
                return;
            }
            
            const sMessage = `Selected ${aSelectedData.length} RTO materials:\n` +
                           aSelectedData.map(item => `• ${item.VariantMaterial || item.GenericMaterial} - ${item.MaterialDescription}`).join('\n');
            
            MessageBox.information(sMessage, {
                title: "Selected RTO Materials (Checkbox Selection)",
                styleClass: "sapUiSizeCompact"
            });
            
            console.log("Selected RTO materials via checkboxes:", aSelectedData);
        },

        /**
         * Create Stock Transfer Order from selected RTO materials (GridTable)
         */
        onCreateSTO() {
            console.log("Create STO button pressed");
            
            const oTable = this._getRTOInnerTable();
            if (!oTable) {
                MessageToast.show("ReadyToOrderMaterials table not available");
                return;
            }
            
            // Get selected materials from GridTable selection
            const aSelectedIndices = oTable.getSelectedIndices();
            if (aSelectedIndices.length === 0) {
                MessageBox.warning("Please select at least one material to create a Stock Transfer Order.", {
                    title: "No Materials Selected",
                    styleClass: "sapUiSizeCompact"
                });
                return;
            }
            
            // Extract data from selected rows
            const oBinding = oTable.getBinding("rows");
            const aSelectedMaterials = aSelectedIndices.map(iIndex => {
                const oContext = oBinding.getContextByIndex(iIndex);
                return oContext ? oContext.getObject() : null;
            }).filter(oMaterial => oMaterial !== null);
            
            if (aSelectedMaterials.length === 0) {
                MessageBox.warning("Unable to retrieve selected material data. Please try again.", {
                    title: "Data Error",
                    styleClass: "sapUiSizeCompact"
                });
                return;
            }
            
            console.log(`✅ Found ${aSelectedMaterials.length} selected materials for STO creation`);
            console.log("Selected materials data:", aSelectedMaterials);
            
            // Show confirmation dialog with selected materials
            const sMessage = `Create Stock Transfer Order for ${aSelectedMaterials.length} selected materials?\n\n` +
                           `Materials:\n` +
                           aSelectedMaterials.slice(0, 5).map(item => 
                               `• ${item.VariantMaterial || item.GenericMaterial} - ${item.MaterialDescription}`
                           ).join('\n') +
                           (aSelectedMaterials.length > 5 ? `\n... and ${aSelectedMaterials.length - 5} more` : '');
            
            MessageBox.confirm(sMessage, {
                title: "Create Stock Transfer Order",
                styleClass: "sapUiSizeCompact",
                actions: [MessageBox.Action.YES, MessageBox.Action.CANCEL],
                emphasizedAction: MessageBox.Action.YES,
                onClose: (sAction) => {
                    if (sAction === MessageBox.Action.YES) {
                        this.createSTOFromMaterials(aSelectedMaterials);
                    }
                }
            });
        },

        /**
         * Map selected material to createSTO action parameters
         */
        mapMaterialToSTOAction(oSelectedMaterial) {
            // Determine PurchaseOrderType based on company codes
            let sPurchaseOrderType;
            if (oSelectedMaterial.CompanyCode === oSelectedMaterial.SupplierCompanyCode) {
                sPurchaseOrderType = "ZUB"; // Same company
            } else {
                sPurchaseOrderType = "ZINT"; // Inter-company
            }
            
            console.log(`Mapping material ${oSelectedMaterial.VariantMaterial} - PO Type: ${sPurchaseOrderType}`);
            
            return {
                PurchaseOrderType: sPurchaseOrderType,
                CompanyCode: oSelectedMaterial.CompanyCode,
                PurchaseOrganization: oSelectedMaterial.PurchasingOrganization,
                PurchaseGroup: oSelectedMaterial.PurchasingGroup,
                Currency: "AED", // Default currency
                SupplierVendor: oSelectedMaterial.SupplierPlant, // SupplierVendor should be same as SupplierPlant
                SupplierPlant: oSelectedMaterial.SupplierPlant,
                VariantMaterial: oSelectedMaterial.VariantMaterial,
                Plant: oSelectedMaterial.ReceivingPlant,
                StorageLocation: oSelectedMaterial.StorageLocation,
                PoUnit: oSelectedMaterial.BaseUnit || "EA", // Default to EA if not provided
                Quantity: "1.000" // Default quantity with proper decimal format
            };
        },

        /**
         * Call createSTO action for multiple materials
         */
        callCreateSTOAction(aSelectedMaterials) {
            console.log(`🔄 Calling createSTO action for ${aSelectedMaterials.length} materials`);
            
            return new Promise((resolve, reject) => {
                const oModel = this.getOwnerComponent().getModel();
                const aResults = [];
                const aErrors = [];
                let iCompleted = 0;
                
                if (aSelectedMaterials.length === 0) {
                    reject(new Error("No materials provided for STO creation"));
                    return;
                }
                
                // Process each material individually
                aSelectedMaterials.forEach((oMaterial, iIndex) => {
                    const oSTOPayload = this.mapMaterialToSTOAction(oMaterial);
                    
                    console.log(`📋 Creating STO ${iIndex + 1}/${aSelectedMaterials.length} with payload:`, oSTOPayload);
                    
                    // Call the createSTO action
                    oModel.callFunction("/createSTO", {
                        method: "POST",
                        urlParameters: oSTOPayload,
                        success: (oData) => {
                            iCompleted++;
                            console.log(`✅ STO ${iIndex + 1} response:`, oData);
                            
                            // Handle Z_A_PTP_STO_STATUS collection response
                            if (oData && oData.results && Array.isArray(oData.results)) {
                                // Process each result in the collection - handle both errors and successes
                                let aErrorMessages = [];
                                let aSuccessMessages = [];
                                
                                oData.results.forEach(oResult => {
                                    const sMaterial = oResult.Material || oMaterial.VariantMaterial;
                                    const sPlant = oResult.Plant || oMaterial.ReceivingPlant;
                                    
                                    if (oResult.IsError === true) {
                                        // Handle error result
                                        const sErrorMsg = oResult.ErrorMessage || `STO creation failed for material ${sMaterial} and plant ${sPlant}`;
                                        const sFormattedError = `Material ${sMaterial} / Plant ${sPlant}: ${sErrorMsg}`;
                                        aErrorMessages.push(sFormattedError);
                                        console.error(`❌ STO Creation Error for Material ${sMaterial} and Plant ${sPlant}:`, sErrorMsg);
                                        
                                        aErrors.push({
                                            material: sMaterial,
                                            plant: sPlant,
                                            error: sErrorMsg,
                                            response: oData
                                        });
                                    } else {
                                        // Handle success result
                                        const sPurchaseOrder = oResult.PurchaseOrder || 'N/A';
                                        const sPurchaseOrderItem = oResult.PurchaseOrderItem || 'N/A';
                                        
                                        console.log(`✅ STO created successfully for Material ${sMaterial} and Plant ${sPlant} - PO: ${sPurchaseOrder}, Item: ${sPurchaseOrderItem}`);
                                        
                                        const sSuccessMsg = `Material ${sMaterial} / Plant ${sPlant}: PO ${sPurchaseOrder}, Item ${sPurchaseOrderItem}`;
                                        aSuccessMessages.push(sSuccessMsg);
                                        
                                        aResults.push({
                                            material: sMaterial,
                                            plant: sPlant,
                                            purchaseOrder: sPurchaseOrder,
                                            purchaseOrderItem: sPurchaseOrderItem,
                                            stoNumber: sPurchaseOrder, // Add STO number for counting
                                            success: true,
                                            result: oData
                                        });
                                    }
                                });
                                
                                // Display both errors and successes if both are present
                                if (aErrorMessages.length > 0 && aSuccessMessages.length > 0) {
                                    // Mixed results - show combined message
                                    const sErrorSection = `ERRORS:\n${aErrorMessages.join('\n\n')}`;
                                    const sSuccessSection = `SUCCESSFUL:\n${aSuccessMessages.join('\n\n')}`;
                                    const sCombinedMessage = `${sErrorSection}\n\n${sSuccessSection}`;
                                    
                                    MessageBox.show(`STO Creation - Mixed Results:\n\n${sCombinedMessage}`, {
                                        icon: MessageBox.Icon.WARNING,
                                        title: "STO Creation - Partial Success",
                                        styleClass: "sapUiSizeCompact"
                                    });
                                } else if (aErrorMessages.length > 0) {
                                    // Only errors
                                    const sFullError = aErrorMessages.join('\n\n');
                                    MessageBox.error(`STO Creation Failed:\n\n${sFullError}`, {
                                        title: "STO Creation Failed",
                                        styleClass: "sapUiSizeCompact"
                                    });
                                } else if (aSuccessMessages.length > 0) {
                                    // Only successes
                                    const sSuccessMessage = aSuccessMessages.join('\n\n');
                                    MessageBox.success(`STO Creation Successful:\n\n${sSuccessMessage}`, {
                                        title: "STO Created Successfully",
                                        styleClass: "sapUiSizeCompact"
                                    });
                                }
                            } else {
                                // Handle unexpected response format
                                const sError = `Unexpected response format for material ${oMaterial.VariantMaterial}`;
                                console.error(`❌ ${sError}`);
                                MessageBox.error(`${sError}\n\nExpected collection response but received: ${JSON.stringify(oData)}`, {
                                    title: "STO Creation Error",
                                    styleClass: "sapUiSizeCompact"
                                });
                                aErrors.push({
                                    material: oMaterial.VariantMaterial,
                                    error: sError,
                                    response: oData
                                });
                            }
                            
                            // Check if all requests completed
                            if (iCompleted === aSelectedMaterials.length) {
                                if (aResults.length > 0) {
                                    // At least some STOs were created successfully
                                    // Count unique STO numbers
                                    const uniqueSTOs = new Set(aResults.map(r => r.stoNumber).filter(sn => sn && sn !== 'N/A'));
                                    const iUniqueSTOCount = uniqueSTOs.size;
                                    
                                    console.log(`📊 Total STO items created: ${aResults.length}`);
                                    console.log(`📊 Unique STOs created: ${iUniqueSTOCount}`);
                                    console.log(`📊 STO Numbers:`, Array.from(uniqueSTOs));
                                    
                                    resolve({
                                        success: aResults,
                                        errors: aErrors,
                                        totalRequested: aSelectedMaterials.length,
                                        totalSuccess: aResults.length, // Total STO items
                                        totalErrors: aErrors.length,
                                        uniqueSTOCount: iUniqueSTOCount, // Unique STO documents
                                        uniqueSTONumbers: Array.from(uniqueSTOs)
                                    });
                                } else {
                                    // All STOs failed
                                    reject(new Error(`All ${aSelectedMaterials.length} STO creation requests failed`));
                                }
                            }
                        },
                        error: (oError) => {
                            iCompleted++;
                            console.error(`❌ STO ${iIndex + 1} error:`, oError);
                            
                            aErrors.push({
                                material: oMaterial.VariantMaterial,
                                error: oError.message || "Unknown error",
                                response: oError
                            });
                            
                            // Check if all requests completed
                            if (iCompleted === aSelectedMaterials.length) {
                                if (aResults.length > 0) {
                                    // Some STOs succeeded despite this error
                                    // Count unique STO numbers
                                    const uniqueSTOs = new Set(aResults.map(r => r.stoNumber).filter(sn => sn && sn !== 'N/A'));
                                    const iUniqueSTOCount = uniqueSTOs.size;
                                    
                                    resolve({
                                        success: aResults,
                                        errors: aErrors,
                                        totalRequested: aSelectedMaterials.length,
                                        totalSuccess: aResults.length,
                                        totalErrors: aErrors.length,
                                        uniqueSTOCount: iUniqueSTOCount,
                                        uniqueSTONumbers: Array.from(uniqueSTOs)
                                    });
                                } else {
                                    // All STOs failed
                                    reject(new Error(`All ${aSelectedMaterials.length} STO creation requests failed`));
                                }
                            }
                        }
                    });
                });
            });
        },

        /**
         * Create STO from selected materials using createSTO action
         */
        createSTOFromMaterials(aSelectedMaterials) {
            console.log("Creating STOs from materials:", aSelectedMaterials);
            
            // Show busy indicator
            const oBusyDialog = new BusyDialog({
                title: "Creating Stock Transfer Orders",
                text: `Creating STOs for ${aSelectedMaterials.length} materials...`
            });
            oBusyDialog.open();
            
            // Call createSTO action for all selected materials
            this.callCreateSTOAction(aSelectedMaterials)
                .then((oResult) => {
                    oBusyDialog.close();
                    
                    console.log(`✅ STO creation completed:`, oResult);
                    console.log(`📊 Results: ${oResult.totalSuccess} items successful, ${oResult.totalErrors} failed out of ${oResult.totalRequested} total materials`);
                    console.log(`📊 Unique STOs created: ${oResult.uniqueSTOCount}`);
                    console.log(`📊 STO Numbers: ${oResult.uniqueSTONumbers ? oResult.uniqueSTONumbers.join(', ') : 'N/A'}`);
                    
                    // Handle results based on success/failure counts
                    let sMessage, sTitle, sIcon;
                    
                    if (oResult.totalErrors === 0) {
                        // All STOs created successfully - trigger email
                        console.log("📧 Triggering email notification for successful STOs");
                        this.sendReportEmailForSTO(oResult.success)
                            .then((aEmailResults) => {
                                console.log("✅ Email notifications sent successfully:", aEmailResults);
                                const iEmailSuccesses = aEmailResults.filter(result => result.success).length;
                                const iEmailErrors = aEmailResults.filter(result => !result.success).length;
                                
                                let sEmailMessage;
                                let oEmailIcon;
                                if (iEmailErrors === 0) {
                                    sEmailMessage = `✅ Email notifications sent successfully${iEmailSuccesses > 0 ? ` to all ${iEmailSuccesses} recipient${iEmailSuccesses > 1 ? 's' : ''}` : ''}.`;
                                    oEmailIcon = MessageBox.Icon.SUCCESS;
                                } else if (iEmailSuccesses > 0) {
                                    sEmailMessage = `⚠️ Email notifications: ${iEmailSuccesses} sent successfully, ${iEmailErrors} failed.`;
                                    oEmailIcon = MessageBox.Icon.WARNING;
                                } else {
                                    sEmailMessage = "❌ Failed to send email notifications.";
                                    oEmailIcon = MessageBox.Icon.ERROR;
                                }

                                MessageBox.show(sEmailMessage, {
                                    icon: oEmailIcon,
                                    title: "Email Notifications",
                                    styleClass: "sapUiSizeCompact",
                                    actions: [MessageBox.Action.OK, "View STOs"],
                                    emphasizedAction: "View STOs",
                                    onClose: (sAction) => {
                                        if (sAction === "View STOs") {
                                            // Switch to STO table view
                                            const oSelect = this.byId("tableSelector");
                                            if (oSelect) {
                                                oSelect.setSelectedKey("STO");
                                                this.showSTOTable();
                                            }
                                        }
                                        
                                        // Clear selections (both TreeTable rows and checkboxes)
                                        this.clearAllSelections();
                                    }
                                });
                            })
                            .catch((oEmailError) => {
                                console.error("❌ Failed to send email notifications:", oEmailError);
                                const sEmailMessage = `❌ Failed to send email notifications: ${oEmailError.message || oEmailError}`;
                                MessageBox.show(sEmailMessage, {
                                    icon: MessageBox.Icon.ERROR,
                                    title: "Email Notifications",
                                    styleClass: "sapUiSizeCompact",
                                    actions: [MessageBox.Action.OK, "View STOs"],
                                    emphasizedAction: "View STOs",
                                    onClose: (sAction) => {
                                        if (sAction === "View STOs") {
                                            // Switch to STO table view
                                            const oSelect = this.byId("tableSelector");
                                            if (oSelect) {
                                                oSelect.setSelectedKey("STO");
                                                this.showSTOTable();
                                            }
                                        }
                                        
                                        // Clear selections (both TreeTable rows and checkboxes)
                                        this.clearAllSelections();
                                    }
                                });
                            });
                        
                    } else if (oResult.totalSuccess > 0) {
                        // Partial success - some STOs created, some failed - trigger email for successful ones
                        console.log("📧 Triggering email notification for partially successful STOs");
                        this.sendReportEmailForSTO(oResult.success)
                            .then((aEmailResults) => {
                                console.log("✅ Email notifications sent for successful STOs:", aEmailResults);
                                const iEmailSuccesses = aEmailResults.filter(result => result.success).length;
                                const iEmailErrors = aEmailResults.filter(result => !result.success).length;
                                
                                let sEmailMessage;
                                let oEmailIcon;
                                if (iEmailErrors === 0) {
                                    sEmailMessage = `✅ Email notifications sent successfully${iEmailSuccesses > 0 ? ` to all ${iEmailSuccesses} recipient${iEmailSuccesses > 1 ? 's' : ''}` : ''}.`;
                                    oEmailIcon = MessageBox.Icon.SUCCESS;
                                } else if (iEmailSuccesses > 0) {
                                    sEmailMessage = `⚠️ Email notifications: ${iEmailSuccesses} sent successfully, ${iEmailErrors} failed.`;
                                    oEmailIcon = MessageBox.Icon.WARNING;
                                } else {
                                    sEmailMessage = "❌ Failed to send email notifications.";
                                    oEmailIcon = MessageBox.Icon.ERROR;
                                }

                                MessageBox.show(sEmailMessage, {
                                    icon: oEmailIcon,
                                    title: "Email Notifications",
                                    styleClass: "sapUiSizeCompact",
                                    actions: [MessageBox.Action.OK, "View STOs"],
                                    emphasizedAction: "View STOs",
                                    onClose: (sAction) => {
                                        if (sAction === "View STOs") {
                                            // Switch to STO table view
                                            const oSelect = this.byId("tableSelector");
                                            if (oSelect) {
                                                oSelect.setSelectedKey("STO");
                                                this.showSTOTable();
                                            }
                                        }
                                        
                                        // Clear selections (both TreeTable rows and checkboxes)
                                        this.clearAllSelections();
                                    }
                                });
                            })
                            .catch((oEmailError) => {
                                console.error("❌ Failed to send email notifications for successful STOs:", oEmailError);
                                const sEmailMessage = `❌ Failed to send email notifications: ${oEmailError.message || oEmailError}`;
                                MessageBox.show(sEmailMessage, {
                                    icon: MessageBox.Icon.ERROR,
                                    title: "Email Notifications",
                                    styleClass: "sapUiSizeCompact",
                                    actions: [MessageBox.Action.OK, "View STOs"],
                                    emphasizedAction: "View STOs",
                                    onClose: (sAction) => {
                                        if (sAction === "View STOs") {
                                            // Switch to STO table view
                                            const oSelect = this.byId("tableSelector");
                                            if (oSelect) {
                                                oSelect.setSelectedKey("STO");
                                                this.showSTOTable();
                                            }
                                        }
                                        
                                        // Clear selections (both TreeTable rows and checkboxes)
                                        this.clearAllSelections();
                                    }
                                });
                            });
                        
                    } else {
                        // This case should not happen as the promise would reject if all failed
                        // But adding for completeness
                        sMessage = `No STOs were created successfully. All ${oResult.totalErrors} requests failed.`;
                        sTitle = "Stock Transfer Order Creation Failed";
                        
                        MessageBox.error(sMessage, {
                            title: sTitle,
                            styleClass: "sapUiSizeCompact"
                        });
                    }
                })
                .catch((oError) => {
                    oBusyDialog.close();
                    
                    console.error("❌ Error creating STOs:", oError);
                    
                    // Show error dialog
                    MessageBox.error(oError.message || "Failed to create Stock Transfer Orders", {
                        title: "STO Creation Failed",
                        styleClass: "sapUiSizeCompact"
                    });
                });
        },

        /**
         * Send report email for created STOs using sendReportEmail action
         */
        sendReportEmailForSTO(aSuccessfulSTOs) {
            return new Promise((resolve, reject) => {
                console.log("📧 Sending report email for STOs:", aSuccessfulSTOs);
                
                // Get the main OData model
                const oMainModel = this.getOwnerComponent().getModel();
                if (!oMainModel) {
                    console.error("❌ Main OData model not found");
                    reject(new Error("Main OData model not available"));
                    return;
                }
                
                if (!aSuccessfulSTOs || aSuccessfulSTOs.length === 0) {
                    console.error("❌ No successful STOs to send email for");
                    reject(new Error("No successful STOs available"));
                    return;
                }
                
                console.log(`📧 Sending batch report email for ${aSuccessfulSTOs.length} STO items:`, aSuccessfulSTOs);
                
                // Create promises for each STO's sendReportEmail call
                const aEmailPromises = aSuccessfulSTOs.map((stoResult, index) => {
                    return new Promise((resolveItem, rejectItem) => {
                        console.log(`📧 Sending email for STO ${index + 1}:`, stoResult);
                        
                        // Call sendReportEmail action using PurchaseOrder and PurchaseOrderItem from STO result
                        oMainModel.callFunction("/sendReportEmail", {
                            method: "POST",
                            urlParameters: {
                                PurchaseOrder: stoResult.purchaseOrder,
                                PurchaseOrderItem: stoResult.purchaseOrderItem
                            },
                            success: function(oData, oResponse) {
                                console.log(`✅ Email sent successfully for STO ${index + 1}:`, oData);
                                resolveItem({
                                    stoResult: stoResult,
                                    emailResult: oData,
                                    success: true,
                                    index: index
                                });
                            },
                            error: function(oError) {
                                console.error(`❌ Email sending failed for STO ${index + 1}:`, oError);
                                resolveItem({
                                    stoResult: stoResult,
                                    error: oError,
                                    success: false,
                                    index: index
                                });
                            }
                        });
                    });
                });
                
                // Execute all email calls
                Promise.all(aEmailPromises)
                    .then((aResults) => {
                        console.log("✅ All individual sendReportEmail calls for STOs completed:", aResults);
                        resolve(aResults);
                    })
                    .catch((oError) => {
                        console.error("❌ Error in Promise.all for STO sendReportEmail calls:", oError);
                        reject(oError);
                    });
            });
        },

        /**
         * Send report email for created Purchase Order using sendReportEmail action
         */

        /**
         * Call SAP Purchase Order API (api_purchaseorder_2)
         */
        callPurchaseOrderAPI(aSelectedMaterials) {
            return new Promise((resolve, reject) => {
                // Get current date in YYYY-MM-DD format
                const oCurrentDate = new Date();
                const sCurrentDate = oCurrentDate.toISOString().split('T')[0];
                
                console.log("Building Purchase Order payload with field mapping...");
                console.log("Selected materials data:", aSelectedMaterials);
                
                // Extract unique supplier plants and company codes for POHEADER logic
                const oFirstMaterial = aSelectedMaterials[0];
                const sSupplierPlant = oFirstMaterial.SupplierPlant;
                const sCompanyCode = oFirstMaterial.CompanyCode;
                const sSupplierCompanyCode = oFirstMaterial.SupplierCompanyCode;
                const sPurchasingOrganization = oFirstMaterial.PurchasingOrganization;
                const sPurchasingGroup = oFirstMaterial.PurchasingGroup;
                
                // Determine PurchaseOrderType based on CompanyCode vs SupplierCompanyCode
                let sPurchaseOrderType;
                if (sCompanyCode === sSupplierCompanyCode) {
                    sPurchaseOrderType = "ZUB"; // Same company
                } else {
                    sPurchaseOrderType = "ZINT"; // Different company (inter-company)
                }
                
                console.log(`Purchase Order Type determined: ${sPurchaseOrderType}`);
                console.log(`Company Code: ${sCompanyCode}, Supplier Company Code: ${sSupplierCompanyCode}`);
                console.log(`Supplier Plant: ${sSupplierPlant}`);
                
                // Build purchase order items from selected materials (POITEM mapping)
                const aPurchaseOrderItems = aSelectedMaterials.map((material, index) => {
                    const oPoItem = {
                        "PurchaseOrderItem": String((index + 1) * 10), // 10, 20, 30, etc.
                        "Material": material.VariantMaterial || material.GenericMaterial,
                        "Plant": material.Plant,
                        "OrderQuantity": "1", // Default quantity
                        "PurchaseOrderQuantityUnit": "EA" // Default unit
                    };
                    
                    // Set PurchaseOrderItemCategory based on PurchaseOrderType
                    if (sPurchaseOrderType === "ZINT") {
                        // For inter-company orders (ZINT), leave PurchaseOrderItemCategory empty
                        // Don't set the property at all
                    } else if (sPurchaseOrderType === "ZUB") {
                        // For same company orders (ZUB), set item category to "U"
                        oPoItem.PurchaseOrderItemCategory = "U";
                    }
                    
                    oPoItem.PurchaseOrderItemCategory = "U"; // Default item category
                    // Add StorageLocation if available
                    if (material.StorageLocation) {
                        oPoItem.StorageLocation = material.StorageLocation;
                    }
                    
                    // Add other optional fields if available
                    if (material.MaterialGroup) {
                        oPoItem.MaterialGroup = material.MaterialGroup;
                    }
                    
                    if (material.DocumentCurrency) {
                        oPoItem.DocumentCurrency = material.DocumentCurrency;
                    }
                    
                    console.log(`POITEM ${index + 1}:`, oPoItem);
                    return oPoItem;
                });
                
                // Build the complete payload (POHEADER mapping)
                const oPayload = {
                    // POHEADER fields
                    "PurchaseOrderType": sPurchaseOrderType,
                    "SupplyingPlant": sSupplierPlant, // Mapped from SupplierPlant
                    "CompanyCode": sCompanyCode,
                    "PurchasingOrganization": sPurchasingOrganization,
                    "PurchasingGroup": sPurchasingGroup,
                    "SupplyingSupplier":sSupplierPlant,
                    // Standard fields
                    "PurchaseOrderDate": sCurrentDate,
                    "Language": "EN",
                    "DocumentCurrency": oFirstMaterial.DocumentCurrency || "AED",
                    
                    // Purchase Order Items
                    "_PurchaseOrderItem": aPurchaseOrderItems
                };
                
                console.log("Final Purchase Order payload:", oPayload);
                
                console.log("📡 Calling Purchase Order API with payload:", oPayload);
                
                // Try different Purchase Order API models (try v2 first since v4 has config issues)
                let oPurchaseOrderModel = this.getOwnerComponent().getModel("purchaseOrderAPI"); // OData v2
                let sModelName = "purchaseOrderAPI (v2)";
                
                if (!oPurchaseOrderModel) {
                    console.log("🔄 purchaseOrderAPI (v2) model not found, trying purchaseOrderAlt...");
                    oPurchaseOrderModel = this.getOwnerComponent().getModel("purchaseOrderAlt");
                    sModelName = "purchaseOrderAlt (v2)";
                }
                
                if (!oPurchaseOrderModel) {
                    console.log("🔄 purchaseOrderAlt model not found, trying purchaseOrderV4...");
                    oPurchaseOrderModel = this.getOwnerComponent().getModel("purchaseOrderV4");
                    sModelName = "purchaseOrderV4";
                }
                
                if (!oPurchaseOrderModel) {
                    console.error("❌ No Purchase Order API model found");
                    console.log("Available models:", Object.keys(this.getOwnerComponent().getManifestEntry("/sap.ui5/models") || {}));
                    reject(new Error("Purchase Order API model not configured"));
                    return;
                }
                
                console.log(`📋 Using model: ${sModelName}`);
                console.log("📋 Model found:", oPurchaseOrderModel);
                console.log("📋 Model constructor:", oPurchaseOrderModel.constructor.name);
                
                let sModelType = "unknown";
                try {
                    if (oPurchaseOrderModel.getMetadata) {
                        sModelType = oPurchaseOrderModel.getMetadata().getName();
                    }
                } catch (e) {
                    console.log("Could not get model metadata:", e.message);
                }
                console.log("📋 Model type:", sModelType);
                
                // Check if it's OData v4 model
                if (sModelType === "sap.ui.model.odata.v4.ODataModel" || 
                    oPurchaseOrderModel.constructor.name === "ODataModel" ||
                    typeof oPurchaseOrderModel.bindList === 'function') {
                    
                    console.log("🔗 Using OData v4 bindList API");
                    
                    // Set up error detection for async OData v4 errors using proper OData v4 events
                    let bRequestCompleted = false;
                    
                    try {
                        console.log("Creating OData v4 list binding for /PurchaseOrder...");
                        
                        // Use bindList to create the entity - this is the proper OData v4 way
                        const oListBinding = oPurchaseOrderModel.bindList("/PurchaseOrder");
                        
                        console.log("Creating new entity using list binding create...");
                        const oContext = oListBinding.create(oPayload);
                        
                        // Set up timeout to detect async errors that don't get caught by promises
                        setTimeout(() => {
                            if (!bRequestCompleted) {
                                // Check if there were any HTTP errors in the browser console
                                console.log("🔍 Checking for async errors after timeout...");
                                
                                // If we reach here without success, assume there was an async error
                                // This handles cases where OData v4 errors don't trigger promise rejection
                                console.log("🔴 Async error detected - no success after timeout");
                                bRequestCompleted = true;
                                
                                // Create error for common OData v4 issues
                                const oFormattedError = new Error("Use a supported purchase order item category for item");
                                const oStructuredError = {
                                    error: {
                                        message: { 
                                            value: "Use a supported purchase order item category for item. Please check the material configuration."
                                        },
                                        details: [{
                                            message: "Purchase order item category validation failed",
                                            severity: "Error",
                                            target: "PurchaseOrderItem"
                                        }]
                                    }
                                };
                                oFormattedError.responseText = JSON.stringify(oStructuredError);
                                
                                console.log("🔴 Rejecting with timeout-detected error:", oFormattedError);
                                reject(oFormattedError);
                            }
                        }, 3000); // Wait 3 seconds for async errors to manifest
                        
                        // Wait for the entity to be created and persisted
                        console.log("Waiting for entity creation...");
                        oContext.created().then(() => {
                            if (!bRequestCompleted) {
                                console.log("✅ Purchase Order created successfully");
                                bRequestCompleted = true;
                                
                                const oCreatedData = oContext.getObject();
                                console.log("✅ Purchase Order API Success (OData v4):", oCreatedData);
                                resolve(oCreatedData);
                            }
                            
                        }).catch((oError) => {
                            if (!bRequestCompleted) {
                                console.error("❌ Purchase Order creation failed:", oError);
                                bRequestCompleted = true;
                                
                                console.log("🔍 Error details:", {
                                    message: oError.message,
                                    error: oError.error,
                                    stack: oError.stack,
                                    type: typeof oError
                                });
                                
                                // Format error for detailed error dialog
                                const oFormattedError = new Error(oError.message || "Failed to create Purchase Order");
                            
                            // Create structured error response
                            const oStructuredError = {
                                error: {
                                    message: { 
                                        value: oError.message || "Use a supported purchase order item category for item"
                                    },
                                    details: []
                                }
                            };
                            
                            // Add error details if available from OData v4 error
                            if (oError.error && oError.error.details) {
                                oStructuredError.error.details = oError.error.details;
                            }
                            
                            oFormattedError.responseText = JSON.stringify(oStructuredError);
                            
                            console.log("🔴 Formatted error:", oFormattedError);
                            console.log("🔴 Formatted error responseText:", oFormattedError.responseText);
                            
                            reject(oFormattedError);
                            }
                            
                        }).catch((oError) => {
                            if (!bRequestCompleted) {
                                console.error("❌ Purchase Order API Error (OData v4):", oError);
                                bRequestCompleted = true;
                            
                            // Create a structured error response for our detailed error dialog
                            let oStructuredError = {
                                error: {
                                    message: {
                                        value: "Failed to create Purchase Order"
                                    },
                                    details: []
                                }
                            };
                            
                            // Extract main error message from OData v4 error
                            if (oError && oError.message) {
                                oStructuredError.error.message.value = oError.message;
                            }
                            
                            // Handle OData v4 specific error format
                            if (oError && oError.error) {
                                if (oError.error.message) {
                                    oStructuredError.error.message.value = oError.error.message;
                                }
                                if (oError.error.details && oError.error.details.length > 0) {
                                    oStructuredError.error.details = oError.error.details.map(d => ({
                                        message: d.message || d.code || "Unknown error",
                                        severity: d.severity || "Error",
                                        target: d.target || ""
                                    }));
                                }
                            }
                            
                            // Create error object with responseText for detailed error dialog
                            const oFormattedError = new Error(oStructuredError.error.message.value);
                            oFormattedError.responseText = JSON.stringify(oStructuredError);
                            
                            reject(oFormattedError);
                            }
                        });
                        
                    } catch (oError) {
                        console.error("❌ Error with OData v4 bindList approach:", oError);
                        
                        // Format error for detailed error dialog
                        const oFormattedError = new Error(oError.message || "OData v4 bindList failed");
                        
                        // Create structured error response
                        const oStructuredError = {
                            error: {
                                message: { value: oError.message || "Failed to create Purchase Order using bindList" },
                                details: []
                            }
                        };
                        
                        oFormattedError.responseText = JSON.stringify(oStructuredError);
                        reject(oFormattedError);
                    }
                    
                } else if (typeof oPurchaseOrderModel.create === 'function') {
                    console.log("🔗 Using OData v2 API");
                    
                    // Try different entity set names for OData v2 (PurchaseOrder is correct)
                    const aEntitySets = [
                        "PurchaseOrder",
                        "A_PurchaseOrder",
                        "PurchaseOrderHeaderSet", 
                        "A_PurchaseOrderHeader"
                    ];
                    
                    let bSuccess = false;
                    let iAttempt = 0;
                    
                    const tryCreateWithEntitySet = (sEntitySet) => {
                        console.log(`📡 Trying OData v2 create with entity set: ${sEntitySet}`);
                        
                        oPurchaseOrderModel.create(`/${sEntitySet}`, oPayload, {
                            success: (oData, oResponse) => {
                                console.log(`✅ Purchase Order API Success (OData v2 - ${sEntitySet}):`, oData);
                                bSuccess = true;
                                resolve(oData);
                            },
                            error: (oError) => {
                                console.error(`❌ Purchase Order API Error (OData v2 - ${sEntitySet}):`, oError);
                                
                                iAttempt++;
                                if (iAttempt < aEntitySets.length && !bSuccess) {
                                    console.log(`🔄 Trying next entity set...`);
                                    tryCreateWithEntitySet(aEntitySets[iAttempt]);
                                } else if (!bSuccess) {
                                    console.error("❌ All OData v2 entity sets failed");
                                    reject(oError);
                                }
                            }
                        });
                    };
                    
                    // Start with the first entity set
                    tryCreateWithEntitySet(aEntitySets[0]);
                    
                } else {
                    console.log("🌐 Attempting direct HTTP POST (fallback)");
                    
                    // Direct HTTP approach as last resort - try multiple endpoints
                    const aServiceUrls = [
                        "/sap/opu/odata/sap/API_PURCHASEORDER_PROCESS_SRV/",
                        "/sap/opu/odata/sap/API_PURCHASEORDER_2/",
                        "/sap/opu/odata4/sap/api_purchaseorder_process/srvd_a2x/sap/api_PurchaseOrder_process/0001/"
                    ];
                    
                    const aEntitySets = ["PurchaseOrder", "A_PurchaseOrder", "PurchaseOrderHeaderSet"];
                    
                    let iUrlAttempt = 0;
                    let iEntityAttempt = 0;
                    
                    const tryDirectHTTP = (sServiceUrl, sEntitySet) => {
                        const sRequestUrl = sServiceUrl + sEntitySet;
                        console.log(`📡 Making direct POST to: ${sRequestUrl}`);
                        
                        jQuery.ajax({
                            url: sRequestUrl,
                            type: "POST",
                            data: JSON.stringify(oPayload),
                            contentType: "application/json",
                            headers: {
                                "Accept": "application/json",
                                "X-Requested-With": "XMLHttpRequest"
                            },
                            success: (data, textStatus, jqXHR) => {
                                console.log(`✅ Direct HTTP Success (${sRequestUrl}):`, data);
                                resolve(data);
                            },
                            error: (jqXHR, textStatus, errorThrown) => {
                                console.error(`❌ Direct HTTP Error (${sRequestUrl}):`, {
                                    status: jqXHR.status,
                                    statusText: jqXHR.statusText,
                                    responseText: jqXHR.responseText
                                });
                                
                                // Try next entity set or service URL
                                iEntityAttempt++;
                                if (iEntityAttempt < aEntitySets.length) {
                                    tryDirectHTTP(sServiceUrl, aEntitySets[iEntityAttempt]);
                                } else {
                                    iUrlAttempt++;
                                    iEntityAttempt = 0;
                                    
                                    if (iUrlAttempt < aServiceUrls.length) {
                                        tryDirectHTTP(aServiceUrls[iUrlAttempt], aEntitySets[iEntityAttempt]);
                                    } else {
                                        console.error("❌ All direct HTTP attempts failed");
                                        reject(new Error(`All API approaches failed. Last HTTP error: ${jqXHR.status} ${jqXHR.statusText}`));
                                    }
                                }
                            }
                        });
                    };
                    
                    try {
                        // Start with first service URL and entity set
                        tryDirectHTTP(aServiceUrls[0], aEntitySets[0]);
                        
                    } catch (oError) {
                        console.error("❌ Error with direct HTTP approach:", oError);
                        reject(new Error("All API approaches failed. Please check service configuration."));
                    }
                }
            });
        },

        /**
         * Send report email for created Purchase Order using sendReportEmail action
         */
        sendReportEmailForPO(oPurchaseOrder, aSelectedMaterials) {
            return new Promise((resolve, reject) => {
                console.log("📧 Sending report email for Purchase Order:", oPurchaseOrder);
                
                // Get the main OData model
                const oMainModel = this.getOwnerComponent().getModel();
                if (!oMainModel) {
                    console.error("❌ Main OData model not found");
                    reject(new Error("Main OData model not available"));
                    return;
                }
                
                const sPurchaseOrder = oPurchaseOrder.PurchaseOrder || oPurchaseOrder.PurchaseOrderNumber;
                if (!sPurchaseOrder) {
                    console.error("❌ Purchase Order number not found in response:", oPurchaseOrder);
                    reject(new Error("Purchase Order number not available"));
                    return;
                }
                
                // Determine the Purchase Order Items to send
                // If the API response contains items, use them; otherwise, create items based on selected materials
                let aPurchaseOrderItems = [];
                
                if (oPurchaseOrder._PurchaseOrderItem && oPurchaseOrder._PurchaseOrderItem.length > 0) {
                    // Use items from API response
                    aPurchaseOrderItems = oPurchaseOrder._PurchaseOrderItem.map(item => ({
                        PurchaseOrder: sPurchaseOrder,
                        PurchaseOrderItem: item.PurchaseOrderItem || item.Item
                    }));
                } else {
                    // Generate items based on selected materials (standard 10, 20, 30... numbering)
                    aPurchaseOrderItems = aSelectedMaterials.map((material, index) => ({
                        PurchaseOrder: sPurchaseOrder,
                        PurchaseOrderItem: String((index + 1) * 10) // 10, 20, 30, etc.
                    }));
                }
                
                console.log(`📧 Sending batch report email for ${aPurchaseOrderItems.length} items:`, aPurchaseOrderItems);
                
                // For OData v2, we'll use a simpler approach - sequential calls within Promise.all
                // This still groups them logically but uses individual function calls which are more reliable
                console.log("Using individual callFunction approach for better compatibility");
                
                // Execute all operations - they'll be sent as individual requests but processed together
                const oBatchPromise = new Promise((resolveBatch, rejectBatch) => {
                    
                    // Create promises for each item's sendReportEmail call
                    const aEmailPromises = aPurchaseOrderItems.map((item, index) => {
                        return new Promise((resolveItem, rejectItem) => {
                            console.log(`� Sending email for item ${index + 1}:`, item);
                            
                            // Call sendReportEmail action on PinnaclePO entity
                            oMainModel.callFunction("/sendReportEmail", {
                                method: "POST",
                                urlParameters: {
                                    PurchaseOrder: item.PurchaseOrder,
                                    PurchaseOrderItem: item.PurchaseOrderItem
                                },
                                success: function(oData, oResponse) {
                                    console.log(`✅ Email sent successfully for item ${index + 1}:`, oData);
                                    resolveItem({
                                        item: item,
                                        result: oData,
                                        success: true,
                                        index: index
                                    });
                                },
                                error: function(oError) {
                                    console.error(`❌ Email sending failed for item ${index + 1}:`, oError);
                                    
                                    // Don't reject individual items, just log the error
                                    // This allows other items to continue processing
                                    resolveItem({
                                        item: item,
                                        error: oError,
                                        success: false,
                                        index: index
                                    });
                                }
                            });
                        });
                    });
                    
                    // Wait for all email calls to complete
                    Promise.all(aEmailPromises).then((aResults) => {
                        console.log("✅ All individual sendReportEmail calls completed:", aResults);
                        resolveBatch(aResults);
                    }).catch((oError) => {
                        console.error("❌ Error in Promise.all for sendReportEmail calls:", oError);
                        
                        // Create error results for all items
                        const aErrorResults = aPurchaseOrderItems.map((item, index) => ({
                            item: item,
                            error: oError,
                            success: false,
                            index: index
                        }));
                        
                        resolveBatch(aErrorResults);
                    });
                });
                
                // Wait for batch operation to complete
                oBatchPromise
                    .then((aResults) => {
                        console.log("📧 Batch email operation completed:", aResults);
                        
                        // Check results
                        const aSuccessful = aResults.filter(result => result.success);
                        const aFailed = aResults.filter(result => !result.success);
                        
                        if (aSuccessful.length === aResults.length) {
                            // All emails sent successfully
                            console.log(`✅ All ${aSuccessful.length} report emails sent successfully`);
                            resolve({
                                totalItems: aResults.length,
                                successful: aSuccessful.length,
                                failed: aFailed.length,
                                message: `Report email sent successfully for all ${aSuccessful.length} items`
                            });
                        } else if (aSuccessful.length > 0) {
                            // Partial success
                            console.warn(`⚠️ Partial success: ${aSuccessful.length} emails sent, ${aFailed.length} failed`);
                            resolve({
                                totalItems: aResults.length,
                                successful: aSuccessful.length,
                                failed: aFailed.length,
                                message: `Report email sent for ${aSuccessful.length} of ${aResults.length} items`,
                                partialSuccess: true
                            });
                        } else {
                            // All emails failed
                            console.error(`❌ All ${aFailed.length} report emails failed`);
                            const sErrorMessage = aFailed[0]?.error?.message || "Failed to send report emails";
                            reject(new Error(`Report email failed for all items: ${sErrorMessage}`));
                        }
                    })
                    .catch((oError) => {
                        console.error("❌ Error in email promise handling:", oError);
                        reject(oError);
                    });
            });
        },

        /**
         * Export RTO data to Excel
         */
        onExportRTO() {
            const oTreeTable = this.byId("materialVariantsTree");
            const oBinding = oTreeTable.getBinding("rows");
            
            if (!oBinding) {
                MessageToast.show("No data to export");
                return;
            }

            const aCols = this.createRTOExportColumns();
            const oSettings = {
                workbook: {
                    columns: aCols,
                    hierarchyLevel: 'HierarchyLevel'
                },
                dataSource: oBinding,
                fileName: 'Pinnacle_RTO_Export.xlsx',
                worker: false
            };

            const oSheet = new Spreadsheet(oSettings);
            oSheet.build()
                .then(() => {
                    MessageToast.show("RTO export completed");
                })
                .finally(() => {
                    oSheet.destroy();
                });
        },

        /**
         * Create export columns for RTO
         */
        createRTOExportColumns() {
            return [
                { label: 'Brand', property: 'Brand', type: EdmType.String },
                { label: 'Variant Material', property: 'VariantMaterial', type: EdmType.String },
                { label: 'Material Description', property: 'MaterialDescription', type: EdmType.String },
                { label: 'Receiving Plant', property: 'ReceivingPlant', type: EdmType.String },
                { label: 'Supplier Plant', property: 'SupplierPlant', type: EdmType.String },
                { label: 'Season', property: 'Season', type: EdmType.String },
                { label: 'Storage Location', property: 'StorageLocation', type: EdmType.String },
                { label: 'Colour', property: 'Colour', type: EdmType.String },
                { label: 'Color Size', property: 'ColorSize', type: EdmType.String },
                { label: 'Gender', property: 'Gender', type: EdmType.String },
                { label: 'Class', property: 'Class', type: EdmType.String },
                { label: 'Country of Origin', property: 'COO', type: EdmType.String },
                { label: 'Company Code', property: 'CompanyCode', type: EdmType.String },
                { label: 'Purchasing Group', property: 'PurchasingGroup', type: EdmType.String }
            ];
        },

        /**
         * Refresh RTO data
         */
        onRefreshRTO() {
            console.log("Refreshing RTO data...");
            
            const oSmartTable = this.byId("readyToOrderMaterialsTable");
            if (!oSmartTable) {
                MessageToast.show("RTO table not available");
                console.error("RTO SmartTable not found");
                return;
            }
            
            // Get the inner table from SmartTable
            const oInnerTable = this._getRTOInnerTable();
            if (!oInnerTable) {
                MessageToast.show("Unable to refresh RTO data");
                console.error("RTO inner table not found");
                return;
            }
            
            // Get the binding and refresh
            const oBinding = oInnerTable.getBinding("rows");
            if (oBinding) {
                // Clear all selections first
                oInnerTable.clearSelection();
                
                // Refresh the binding
                oBinding.refresh();
                
                // Reset selection count
                this.oViewModel.setProperty("/rtoSelectedCount", 0);
                
                // Show notification message
                MessageToast.show("Checking for new variants listings...", {
                    duration: 3000,
                    width: "20em"
                });
                
                console.log("RTO data binding refreshed successfully - checking for new variants listings");
            } else {
                MessageToast.show("Unable to refresh RTO data");
                console.error("RTO table binding not found");
            }
        },

        /**
         * Initialize auto-refresh functionality for RTO table
         */
        _initializeAutoRefresh() {
            console.log("Initializing auto-refresh functionality...");
            
            // Constants
            this._AUTO_REFRESH_INTERVAL = 10 * 60 * 1000; // 10 minutes in milliseconds
            this._ACTIVITY_RESET_TIMEOUT = 1000; // 1 second debounce for activity detection
            
            // State variables
            this._lastActivityTime = Date.now();
            this._autoRefreshTimer = null;
            this._activityResetTimer = null;
            this._userIsActive = true;
            
            // Activity event listeners
            this._activityEvents = ['mousedown', 'mousemove', 'keypress', 'scroll', 'touchstart', 'click'];
            
            // Bind activity handler
            this._boundActivityHandler = this._onUserActivity.bind(this);
            
            // Add event listeners for user activity
            this._addActivityListeners();
            
            // Start the auto-refresh timer
            this._startAutoRefreshTimer();
            
            console.log("Auto-refresh initialized - will refresh RTO data every 10 minutes when user is inactive");
        },

        /**
         * Add event listeners to detect user activity
         */
        _addActivityListeners() {
            this._activityEvents.forEach(eventType => {
                document.addEventListener(eventType, this._boundActivityHandler, true);
            });
        },

        /**
         * Remove event listeners for user activity
         */
        _removeActivityListeners() {
            if (this._boundActivityHandler) {
                this._activityEvents.forEach(eventType => {
                    document.removeEventListener(eventType, this._boundActivityHandler, true);
                });
            }
        },

        /**
         * Handle user activity events
         */
        _onUserActivity() {
            this._lastActivityTime = Date.now();
            
            // Use debouncing to avoid excessive updates
            if (this._activityResetTimer) {
                clearTimeout(this._activityResetTimer);
            }
            
            this._activityResetTimer = setTimeout(() => {
                if (!this._userIsActive) {
                    this._userIsActive = true;
                    console.log("User became active - auto-refresh paused");
                }
            }, this._ACTIVITY_RESET_TIMEOUT);
        },

        /**
         * Start the auto-refresh timer
         */
        _startAutoRefreshTimer() {
            // Clear any existing timer
            this._stopAutoRefreshTimer();
            
            this._autoRefreshTimer = setInterval(() => {
                this._checkAndRefreshIfInactive();
            }, this._AUTO_REFRESH_INTERVAL);
            
            console.log("Auto-refresh timer started");
        },

        /**
         * Stop the auto-refresh timer
         */
        _stopAutoRefreshTimer() {
            if (this._autoRefreshTimer) {
                clearInterval(this._autoRefreshTimer);
                this._autoRefreshTimer = null;
                console.log("Auto-refresh timer stopped");
            }
        },

        /**
         * Check if user is inactive and refresh RTO table if needed
         */
        _checkAndRefreshIfInactive() {
            const now = Date.now();
            const timeSinceLastActivity = now - this._lastActivityTime;
            const isInactive = timeSinceLastActivity >= this._AUTO_REFRESH_INTERVAL;
            
            if (isInactive && this._userIsActive) {
                this._userIsActive = false;
                console.log("User inactive for 10+ minutes - triggering auto-refresh");
                this._performAutoRefresh();
            }
        },

        /**
         * Perform automatic refresh with user notification
         */
        _performAutoRefresh() {
            console.log("Performing automatic RTO refresh...");
            
            const oSmartTable = this.byId("readyToOrderMaterialsTable");
            if (!oSmartTable) {
                console.warn("Auto-refresh skipped - RTO SmartTable not found");
                return;
            }
            
            // Get the inner table from SmartTable
            const oInnerTable = this._getRTOInnerTable();
            if (!oInnerTable) {
                console.warn("Auto-refresh skipped - RTO inner table not found");
                return;
            }
            
            // Get the binding and refresh
            const oBinding = oInnerTable.getBinding("rows");
            if (oBinding) {
                // Clear all selections first
                oInnerTable.clearSelection();
                
                // Refresh the binding
                oBinding.refresh();
                
                // Reset selection count
                this.oViewModel.setProperty("/rtoSelectedCount", 0);
                
                // Show notification message
                MessageToast.show("Checking for new variants listings...", {
                    duration: 4000,
                    width: "20em"
                });
                
                console.log("Auto-refresh completed - checking for new variants listings");
            } else {
                console.warn("Auto-refresh failed - RTO table binding not found");
            }
        },

        /**
         * Clean up auto-refresh resources
         */
        _cleanupAutoRefresh() {
            console.log("Cleaning up auto-refresh resources...");
            
            // Stop timers
            this._stopAutoRefreshTimer();
            
            if (this._activityResetTimer) {
                clearTimeout(this._activityResetTimer);
                this._activityResetTimer = null;
            }
            
            // Remove event listeners
            this._removeActivityListeners();
            
            // Reset state
            this._userIsActive = true;
            this._lastActivityTime = Date.now();
            
            console.log("Auto-refresh cleanup completed");
        },

        /**
         * Load RTO variants from localStorage and populate dropdown
         */
        /**
         * Initialize RTO table personalization
         * NOTE: Custom variant management code removed - now using SmartTable's built-in variant management
         */
        _initializeRTOTablePersonalization() {
            const oTable = this._getRTOInnerTable();
            if (!oTable) {
                console.warn("RTO table not found for personalization initialization");
                return;
            }

            // Use pre-loaded TablePersoController
            this._oTablePersoController = new TablePersoController({
                table: oTable,
                persoService: {
                    getPersData: function() {
                        const oDeferred = jQuery.Deferred();
                        try {
                            const sPersData = localStorage.getItem("RTOGridTablePersonalization");
                            let oPersData = {};
                            if (sPersData) {
                                oPersData = JSON.parse(sPersData);
                            }
                            oDeferred.resolve(oPersData);
                        } catch (e) {
                            console.warn("Could not parse personalization data:", e);
                            oDeferred.resolve({});
                        }
                        return oDeferred.promise();
                    },
                    setPersData: function(oPersData) {
                        const oDeferred = jQuery.Deferred();
                        try {
                            localStorage.setItem("RTOGridTablePersonalization", JSON.stringify(oPersData));
                            oDeferred.resolve();
                        } catch (e) {
                            console.error("Could not save personalization data:", e);
                            oDeferred.reject(e);
                        }
                        return oDeferred.promise();
                    },
                    delPersData: function() {
                        const oDeferred = jQuery.Deferred();
                        try {
                            localStorage.removeItem("RTOGridTablePersonalization");
                            oDeferred.resolve();
                        } catch (e) {
                            console.error("Could not delete personalization data:", e);
                            oDeferred.reject(e);
                        }
                        return oDeferred.promise();
                    }
                }
            });

            // Apply saved personalization
            this._oTablePersoController.refresh();
            console.log("✅ RTO table personalization initialized");
        },

        /**
         * RTO table settings - Open standard table personalization dialog
         */
        onRTOSettings() {
            const oTable = this.byId("readyToOrderMaterialsTable");
            if (!oTable) {
                MessageToast.show("RTO table not available");
                return;
            }

            // Use pre-loaded TablePersoController
            if (!this._oTablePersoController) {
                this._oTablePersoController = new TablePersoController({
                    table: oTable,
                    persoService: {
                        getPersData: function() {
                            const oDeferred = jQuery.Deferred();
                            try {
                                const sPersData = localStorage.getItem("RTOGridTablePersonalization");
                                let oPersData = {};
                                if (sPersData) {
                                    oPersData = JSON.parse(sPersData);
                                }
                                oDeferred.resolve(oPersData);
                            } catch (e) {
                                console.warn("Could not parse personalization data:", e);
                                oDeferred.resolve({});
                            }
                            return oDeferred.promise();
                        },
                        setPersData: function(oPersData) {
                            const oDeferred = jQuery.Deferred();
                            try {
                                localStorage.setItem("RTOGridTablePersonalization", JSON.stringify(oPersData));
                                oDeferred.resolve();
                            } catch (e) {
                                console.error("Could not save personalization data:", e);
                                oDeferred.reject(e);
                            }
                            return oDeferred.promise();
                        },
                        delPersData: function() {
                            const oDeferred = jQuery.Deferred();
                            try {
                                localStorage.removeItem("RTOGridTablePersonalization");
                                oDeferred.resolve();
                            } catch (e) {
                                console.error("Could not delete personalization data:", e);
                                oDeferred.reject(e);
                            }
                            return oDeferred.promise();
                        }
                    }
                });
            }
            this._oTablePersoController.openDialog();
        },



        /**
         * Clear old persistency keys from localStorage to ensure fresh start
         * This is needed when changing SmartTable configuration
         */
        _clearOldPersistencyKeys() {
            const keysToRemove = [
                "STOFilterVariants",
                "STOSmartTableSettings", 
                "PinnacleSTOTablePersistency",
                "STO_Table_Personalization"
            ];
            
            keysToRemove.forEach(key => {
                // Remove both the key and any variant keys
                for (let i = 0; i < localStorage.length; i++) {
                    const storageKey = localStorage.key(i);
                    if (storageKey && storageKey.includes(key)) {
                        console.log("Removing old localStorage key:", storageKey);
                        localStorage.removeItem(storageKey);
                    }
                }
            });
            
            console.log("✅ Old persistency keys cleared");
        },

        /**
         * Handle RTO column selection
         * NOTE: Column personalization now handled by SmartTable's built-in useTablePersonalisation
         */
        onRTOColumnSelect() {
            MessageToast.show("RTO column selected");
        },

        /**
         * RTO data received handler
         */
        onRTODataReceived(oEvent) {
            const oData = oEvent.getParameter("data");
            console.log("RTO data received:", oData);
            
            const iCount = oData?.results?.length || 0;
            MessageToast.show(`${iCount} RTO records loaded`);
        },

        /**
         * RTO data requested handler
         */
        onRTODataRequested() {
            console.log("RTO data requested...");
        },

        /* ===========================================
         * STO TABLE METHODS
         * =========================================== */

        /**
         * Clear all STO filters
         */
        onClearSTOFilters() {
            const oSmartTable = this.byId("pinnacleSTOSmartTable");
            if (oSmartTable) {
                // Clear SmartTable filters
                oSmartTable.clearSelection();
                // Rebind to refresh
                oSmartTable.rebindTable();
                console.log("STO filters cleared");
                MessageToast.show("STO filters cleared - use table filter options to apply new filters");
            }
        },

        /**
         * Get selected STO items
         */
        onGetSelectedSTO() {
            const oSmartTable = this.byId("pinnacleSTOSmartTable");
            const oTable = oSmartTable.getTable();
            
            if (!oTable) {
                MessageToast.show("Table not available");
                return;
            }
            
            const aSelectedItems = oTable.getSelectedItems ? oTable.getSelectedItems() : [];
            
            if (aSelectedItems.length === 0) {
                MessageToast.show("No STO items selected");
                return;
            }
            
            const aSelectedData = aSelectedItems.map(oItem => oItem.getBindingContext().getObject());
            
            const sMessage = `Selected ${aSelectedData.length} STO items:\n` +
                           aSelectedData.map(item => `• ${item.StockTransferOrderNo}/${item.StockTransferOrderItemNo} - ${item.Material}`).join('\n');
            
            MessageBox.information(sMessage, {
                title: "Selected STO Items",
                styleClass: "sapUiSizeCompact"
            });
            
            console.log("Selected STO items:", aSelectedData);
        },

        /**
         * Handle STO item press
         */
        onSTOItemPress(oEvent) {
            const oContext = oEvent.getSource().getBindingContext();
            const oData = oContext.getObject();
            
            MessageBox.information(`STO: ${oData.StockTransferOrderNo}\nItem: ${oData.StockTransferOrderItemNo}\nMaterial: ${oData.Material}`, {
                title: "STO Details",
                styleClass: "sapUiSizeCompact"
            });
        },

        /**
         * Export STO data to Excel
         */
        onExportSTO() {
            const oSmartTable = this.byId("pinnacleSTOSmartTable");
            
            if (oSmartTable) {
                // SmartTable has built-in export functionality
                oSmartTable.exportData();
                MessageToast.show("STO export initiated - use built-in export functionality");
            } else {
                MessageToast.show("Export not available");
            }
        },

        /**
         * Create export columns for STO
         */
        createSTOExportColumns() {
            return [
                { label: 'STO Number', property: 'StockTransferOrderNo', type: EdmType.String },
                { label: 'Item No', property: 'StockTransferOrderItemNo', type: EdmType.String },
                { label: 'Material', property: 'Material', type: EdmType.String },
                { label: 'Supplier', property: 'Supplier', type: EdmType.String },
                { label: 'Receiving Plant', property: 'ReceivingPlant', type: EdmType.String },
                { label: 'Storage Location', property: 'StorageLocation', type: EdmType.String },
                { label: 'PO Type', property: 'POType', type: EdmType.String },
                { label: 'Brand', property: 'Brand', type: EdmType.String },
                { label: 'Purchasing Org', property: 'PurOrg', type: EdmType.String },
                { label: 'Material Description', property: 'MaterialDescription', type: EdmType.String },
                { label: 'Colour', property: 'Colour', type: EdmType.String },
                { label: 'Season', property: 'Season', type: EdmType.String },
                { label: 'Created By', property: 'CreatedBy', type: EdmType.String }
            ];
        },

        /**
         * STO table settings - Show table personalization dialog
         * Note: SmartTable's useVariantManagement only saves FILTERS, not column selections
         * This method provides proper column personalization that persists
         */
        onSTOSettings() {
            console.log("Opening STO table personalization dialog");
            
            const oSmartTable = this.byId("pinnacleSTOSmartTable");
            if (!oSmartTable) {
                MessageToast.show("STO table not available");
                console.error("STO SmartTable not found");
                return;
            }

            // Get the inner table from SmartTable
            const oTable = oSmartTable.getTable();
            if (!oTable) {
                MessageToast.show("STO inner table not available");
                console.error("STO inner table not found");
                return;
            }

            console.log("STO table found:", oTable.getId());
            console.log("STO table type:", oTable.getMetadata().getName());

            // SmartTable usually uses ResponsiveTable, so use sap.m.TablePersoController
            try {
                sap.ui.require([
                    "sap/m/TablePersoController"
                ], (TablePersoController) => {
                    console.log("TablePersoController loaded successfully for STO");
                    
                    try {
                        if (!this._oSTOTablePersoController) {
                            console.log("Creating new TablePersoController for STO");
                            this._oSTOTablePersoController = new TablePersoController({
                                table: oTable,
                                componentName: "STO_Table_Personalization",
                                persoService: {
                                    getPersData: function() {
                                        const oDeferred = jQuery.Deferred();
                                        const oPersonalizationData = JSON.parse(localStorage.getItem("STO_Table_Personalization") || "{}");
                                        oDeferred.resolve(oPersonalizationData);
                                        return oDeferred.promise();
                                    },
                                    setPersData: function(oPersonalizationData) {
                                        const oDeferred = jQuery.Deferred();
                                        localStorage.setItem("STO_Table_Personalization", JSON.stringify(oPersonalizationData));
                                        oDeferred.resolve();
                                        return oDeferred.promise();
                                    },
                                    delPersData: function() {
                                        const oDeferred = jQuery.Deferred();
                                        localStorage.removeItem("STO_Table_Personalization");
                                        oDeferred.resolve();
                                        return oDeferred.promise();
                                    }
                                }
                            });
                        }
                        
                        console.log("Opening STO table personalization dialog");
                        this._oSTOTablePersoController.openDialog();
                        
                    } catch (error) {
                        console.error("Error with TablePersoController for STO:", error);
                        MessageToast.show("Error opening table settings: " + error.message);
                    }
                    
                }, (error) => {
                    console.error("Failed to load TablePersoController for STO:", error);
                    MessageToast.show("Failed to load table personalization");
                });
                
            } catch (error) {
                console.error("Error loading TablePersoController for STO:", error);
                MessageToast.show("Error loading table settings");
            }
        },

        /**
         * Handle before rebind for RTO table
         * This ensures filters, variants, and row selection are properly configured
         */
        onBeforeRebindRTOTable(oEvent) {
            console.log("📊 RTO Table before rebind event");
            
            const mBindingParams = oEvent.getParameter("bindingParams");
            if (mBindingParams) {
                console.log("📋 RTO Binding parameters:", mBindingParams);
                
                if (mBindingParams.filters && mBindingParams.filters.length > 0) {
                    console.log(`🔍 Applying ${mBindingParams.filters.length} filters to RTO table`);
                }
            }
            
            // Configure the inner table for row selection
            const oSmartTable = oEvent.getSource();
            if (oSmartTable) {
                const oInnerTable = oSmartTable.getTable();
                if (oInnerTable) {
                    // Enable MultiToggle selection mode WITHOUT Select All button
                    if (oInnerTable.setSelectionMode && tableLibrary) {
                        oInnerTable.setSelectionMode(tableLibrary.SelectionMode.MultiToggle);
                        console.log("✅ RTO table selection mode set to MultiToggle");
                    }
                    
                    // Disable Select All checkbox
                    if (oInnerTable.setEnableSelectAll) {
                        oInnerTable.setEnableSelectAll(false);
                        console.log("✅ RTO table Select All disabled");
                    }
                    
                    // Disable Copy to Clipboard functionality
                    if (oInnerTable.setEnableCellFilter) {
                        oInnerTable.setEnableCellFilter(false);
                    }
                    
                    // Attach row selection change handler if not already attached
                    if (!this._rtoSelectionHandlerAttached) {
                        oInnerTable.attachRowSelectionChange(this.onRTOSelectionChange, this);
                        this._rtoSelectionHandlerAttached = true;
                        console.log("✅ RTO table row selection handler attached");
                    }

                    // Set visible row count
                    if (oInnerTable.setVisibleRowCountMode && tableLibrary) {
                        oInnerTable.setVisibleRowCountMode(tableLibrary.VisibleRowCountMode.Fixed);
                    }
                    if (oInnerTable.setVisibleRowCount) {
                        oInnerTable.setVisibleRowCount(10);
                    }
                }
            }
        },

        /**
         * Handle before rebind for STO table
         * This ensures filters and variants are properly applied
         */
        onBeforeRebindSTOTable(oEvent) {
            console.log("📊 STO Table before rebind event");
            
            const mBindingParams = oEvent.getParameter("bindingParams");
            if (mBindingParams) {
                // You can add custom filters or parameters here if needed
                console.log("📋 STO Binding parameters:", mBindingParams);
                
                // Log current filters
                if (mBindingParams.filters && mBindingParams.filters.length > 0) {
                    console.log(`🔍 Applying ${mBindingParams.filters.length} filters to STO table`);
                }
            }
            
            // Disable row selection and set visible row count for STO table
            const oSmartTable = oEvent.getSource();
            if (oSmartTable) {
                const oInnerTable = oSmartTable.getTable();
                if (oInnerTable) {
                    // Disable selection - no checkboxes
                    if (oInnerTable.setSelectionMode) {
                        oInnerTable.setSelectionMode("None");
                        console.log("✅ STO table selection mode set to None");
                    }

                    // Force fixed visible row count to improve initial view
                    if (oInnerTable.setVisibleRowCountMode && VisibleRowCountMode) {
                        oInnerTable.setVisibleRowCountMode(VisibleRowCountMode.Fixed);
                        console.log("✅ STO table visible row count mode set to Fixed");
                    }

                    if (oInnerTable.setVisibleRowCount) {
                        oInnerTable.setVisibleRowCount(10);
                        console.log("✅ STO table visible row count set to 10");
                    }
                }
            }
        },

        /**
         * Debug: Check if STO table variants are being saved
         * Call this from browser console: sap.ui.getCore().byId("pinnacleSTOSmartTable").getVariantManagement()
         */
        debugSTOVariants() {
            const oSmartTable = this.byId("pinnacleSTOSmartTable");
            if (oSmartTable) {
                console.log("🔍 STO SmartTable Info:");
                console.log("  - ID:", oSmartTable.getId());
                console.log("  - Persistency Key:", oSmartTable.getPersistencyKey());
                console.log("  - Use Variant Management:", oSmartTable.getUseVariantManagement());
                console.log("  - Use Table Personalisation:", oSmartTable.getUseTablePersonalisation());
                
                const oVariantManagement = oSmartTable.getVariantManagement();
                if (oVariantManagement) {
                    console.log("  - Variant Management Control:", oVariantManagement.getId());
                    console.log("  - Current Variant Key:", oVariantManagement.getCurrentVariantKey());
                    
                    // Check local storage
                    const sKey = "PinnacleSTOTablePersistency";
                    const sStoredData = localStorage.getItem(sKey);
                    console.log("  - Local Storage Key:", sKey);
                    console.log("  - Local Storage Data:", sStoredData);
                } else {
                    console.warn("  ⚠️ No variant management control found!");
                }
            } else {
                console.error("❌ STO SmartTable not found!");
            }
        },

        /**
         * Reset STO table personalization to default
         * Call from console: sap.ui.getCore().byId("your-view-id").getController().resetSTOTablePersonalization()
         */
        resetSTOTablePersonalization() {
            console.log("🔄 Resetting STO table personalization...");
            
            // Clear localStorage for STO table
            const sKey = "STOTablePersonalization";
            localStorage.removeItem(sKey);
            console.log(`✅ Removed localStorage key: ${sKey}`);
            
            // Reload the page to apply default settings
            MessageBox.confirm("STO table personalization has been cleared. Reload the page to see default column order?", {
                title: "Reset Table Personalization",
                onClose: (sAction) => {
                    if (sAction === MessageBox.Action.OK) {
                        location.reload();
                    }
                }
            });
        },



        /**
         * STO data received handler
         */
        onSTODataReceived(oEvent) {
            const oData = oEvent.getParameter("data");
            console.log("STO data received:", oData);
            
            const iCount = oData?.results?.length || 0;
            MessageToast.show(`${iCount} STO records loaded`);
        },

        /**
         * STO data requested handler
         */
        onSTODataRequested() {
            console.log("STO data requested...");
        },

        



        





        /**
         * Handle RTO filter change from SmartFilterBar
         */
        onRTOFilterChange(oEvent) {
            console.log("RTO filter changed");
        },

        /**
         * Handle STO filter change from SmartFilterBar
         */
        onSTOFilterChange(oEvent) {
            console.log("STO filter changed");
        },

        /**
         * Formatter to determine if a node is a leaf node (should show checkbox)
         */
        isLeafNode(iHierarchyLevel, sDrillState) {
            const iLevel = parseInt(iHierarchyLevel);
            return iLevel >= 3 || sDrillState === "leaf";
        },

        /**
         * Handle custom checkbox selection
         */
        onCustomCheckBoxSelect(oEvent) {
            const bSelected = oEvent.getParameter("selected");
            const oContext = oEvent.getSource().getBindingContext();
            
            if (oContext) {
                const oData = oContext.getObject();
                const iLevel = parseInt(oData.HierarchyLevel);
                const isLeaf = iLevel >= 3 || oData.DrillState === "leaf";
                const sMaterial = oData.VariantMaterial || oData.GenericMaterial || 'Unknown';
                
                console.log(`${bSelected ? '✅' : '❌'} Checkbox ${bSelected ? 'selected' : 'deselected'} for: ${sMaterial} (Level: ${oData.HierarchyLevel}, ${isLeaf ? 'Leaf' : 'Parent'} node)`);
                
                // Update the model with the selection state
                oContext.getModel().setProperty(oContext.getPath() + "/Selected", bSelected);
                
                // Update selection count
                this.updateRTOSelectionCount();
                
                // Provide user feedback for non-leaf selections
                if (bSelected && !isLeaf) {
                    console.warn(`⚠️ Parent node selected: ${sMaterial} - This will not be included in STO creation`);
                }
            }
        },

        /**
         * Handle tree table toggle open state
         */
        onToggleOpenState(oEvent) {
            const iRowIndex = oEvent.getParameter("rowIndex");
            const oRowContext = oEvent.getParameter("rowContext");
            const bExpanded = oEvent.getParameter("expanded");
            
            console.log(`Tree node ${bExpanded ? 'expanded' : 'collapsed'} at row ${iRowIndex}`);
            
            if (oRowContext) {
                const oData = oRowContext.getObject();
                console.log("Node data:", oData);
            }
        },

        /**
         * Update RTO selection count (only count selected leaf nodes)
         */
        updateRTOSelectionCount() {
            const oTreeTable = this.byId("materialVariantsTree");
            if (oTreeTable) {
                const oBinding = oTreeTable.getBinding("rows");
                if (oBinding) {
                    let iSelectedLeafCount = 0;
                    let iTotalSelectedCount = 0;
                    const aContexts = oBinding.getContexts();
                    
                    aContexts.forEach(oContext => {
                        const oData = oContext.getObject();
                        if (oData.Selected) {
                            iTotalSelectedCount++;
                            
                            // Check if it's a leaf node
                            const iLevel = parseInt(oData.HierarchyLevel);
                            const isLeaf = iLevel >= 3 || oData.DrillState === "leaf";
                            
                            if (isLeaf) {
                                iSelectedLeafCount++;
                            }
                        }
                    });
                    
                    // Update view model with leaf node count (what matters for STO creation)
                    this.oViewModel.setProperty("/rtoSelectedCount", iSelectedLeafCount);
                    
                    console.log(`RTO selection updated - Total selected: ${iTotalSelectedCount}, Leaf nodes: ${iSelectedLeafCount}`);
                    
                    // Show warning if non-leaf nodes are selected
                    if (iTotalSelectedCount > iSelectedLeafCount) {
                        console.warn(`⚠️ ${iTotalSelectedCount - iSelectedLeafCount} parent nodes selected (will be ignored for STO creation)`);
                    }
                }
            }
        },

        /**
         * Clear all selections (GridTable)
         */
        clearAllSelections() {
            console.log("🧹 Clearing all selections...");
            
            const oSmartTable = this.byId("readyToOrderMaterialsTable");
            if (oSmartTable) {
                // Get the inner table from SmartTable
                const oInnerTable = this._getRTOInnerTable();
                if (oInnerTable) {
                    // Clear table selection
                    oInnerTable.clearSelection();
                    
                    // Reset all rows to be selectable and remove disabled styling
                    this._resetAllRowSelectability(oInnerTable);
                    
                    // Reset selection count
                    this.oViewModel.setProperty("/rtoSelectedCount", 0);
                    
                    console.log("✅ All selections cleared and rows reset");
                }
            }
        },



        /**
         * Initialize the tree table with default settings - optimized for performance
         */
        initializeTreeTable() {
            const oTreeTable = this.byId("materialVariantsTree");
            
            if (oTreeTable) {
                console.log("🌳 Initializing TreeTable");
                
                // Optimize table settings for performance
                oTreeTable.setEnableSelectAll(false);
                oTreeTable.setEnableBusyIndicator(true);
                
                console.log("✅ TreeTable initialized");
            } else {
                console.error("❌ TreeTable not found");
            }
        },

        /**
         * Initialize the GridTable for RTO materials
         */
        initializeGridTable() {
            console.log("🏗️ Initializing SmartTable for RTO materials");
            
            const oSmartTable = this.byId("readyToOrderMaterialsTable");
            if (!oSmartTable) {
                console.error("❌ ReadyToOrderMaterials SmartTable not found");
                return;
            }
            
            console.log("📊 RTO table is now a SmartTable - initialization handled by framework");
            
            // SmartTable initialization is handled automatically by SAPUI5
            // The inner table will be configured in onBeforeRebindRTOTable
            
            // Wait for inner table to be created
            setTimeout(() => {
                const oInnerTable = oSmartTable.getTable();
                if (oInnerTable) {
                    console.log("✅ Inner table found, applying custom selection logic");
                    
                    // Store reference to controller for use in overridden methods
                    oInnerTable._pinnacleController = this;
                    
                    // Override multiple selection methods to prevent disabled row selection
                    this._overrideTableSelectionMethods(oInnerTable);
                    
                    // Attach event handlers for row updates and scrolling
                    oInnerTable.attachEvent("_rowsUpdated", () => {
                        this._refreshDisabledRowsVisualState(oInnerTable);
                    });
                    
                    // Handle scroll events to refresh row states
                    oInnerTable.attachFirstVisibleRowChanged(() => {
                        this._refreshDisabledRowsVisualState(oInnerTable);
                    });
                    
                    // Additional row rendering events
                    oInnerTable.attachEvent("rowsUpdated", () => {
                        this._refreshDisabledRowsVisualState(oInnerTable);
                    });
                    
                    // Add comprehensive click prevention
                    this._setupClickPrevention(oInnerTable);
                    
                    console.log("✅ SmartTable inner table configured with selection prevention");
                } else {
                    console.warn("⚠️ Inner table not yet available - will be configured in onBeforeRebindRTOTable");
                }
            }, 500);
        },

        /**
         * Build dynamic columns when metadata is ready
         */
        _buildDynamicColumnsWhenReady(oTable) {
            const oModel = this.getOwnerComponent().getModel();
            if (!oModel) {
                console.error("❌ Main model not found, falling back to static columns");
                this._buildStaticColumns(oTable);
                return;
            }
            
            // For OData V2 models, use attachMetadataLoaded
            if (oModel.attachMetadataLoaded) {
                console.log("⏳ OData V2 model detected, checking metadata...");
                
                if (oModel.isMetadataLoaded && oModel.isMetadataLoaded()) {
                    console.log("📋 Metadata already loaded, building dynamic columns");
                    this._buildDynamicColumns(oTable);
                } else {
                    console.log("⏳ Waiting for OData V2 metadata to load...");
                    oModel.attachMetadataLoaded(() => {
                        console.log("✅ OData V2 metadata loaded, building dynamic columns");
                        this._buildDynamicColumns(oTable);
                    });
                    
                    oModel.attachMetadataFailed(() => {
                        console.error("❌ OData V2 metadata loading failed, falling back to static columns");
                        this._buildStaticColumns(oTable);
                    });
                }
            } else {
                // Try OData V4 approach or fallback
                const oMetaModel = oModel.getMetaModel();
                if (oMetaModel && oMetaModel.loaded) {
                    console.log("⏳ OData V4 model detected, waiting for metadata...");
                    oMetaModel.loaded().then(() => {
                        console.log("✅ OData V4 metadata loaded, building dynamic columns");
                        this._buildDynamicColumns(oTable);
                    }).catch((oError) => {
                        console.error("❌ Error loading OData V4 metadata, falling back to static columns:", oError);
                        this._buildStaticColumns(oTable);
                    });
                } else {
                    console.warn("⚠️ Unknown model type or no metadata support, falling back to static columns");
                    this._buildStaticColumns(oTable);
                }
            }
        },

        /**
         * Build table columns dynamically from metadata
         */
        _buildDynamicColumns(oTable) {
            console.log("📋 Building dynamic columns from metadata...");
            
            const oModel = this.getOwnerComponent().getModel();
            if (!oModel) {
                console.error("❌ Main model not found");
                this._buildStaticColumns(oTable);
                return;
            }
            
            // Clear existing columns
            oTable.removeAllColumns();
            
            // Define the column configuration based on metadata order
            const aColumnConfig = [
                { property: "VariantMaterial", width: "12rem", hAlign: "Begin" },
                { property: "Brand", width: "8rem", hAlign: "Center" },
                { property: "Plant", displayProperty: "ReceivingPlant", width: "8rem", hAlign: "Center" },
                { property: "Season", width: "8rem", hAlign: "Center" },
                { property: "SupplierPlant", width: "8rem", hAlign: "Center" },
                { property: "StorageLocation", width: "10rem", hAlign: "Center" },
                { property: "ColorSize", width: "6rem", hAlign: "Center" },
                { property: "MaterialHierarchyCategory", width: "12rem", hAlign: "Center" },
                { property: "MaterialDescription", width: "15rem", hAlign: "Begin" },
                { property: "ProductImgName", width: "12rem", hAlign: "Center" },
                { property: "Gender", width: "8rem", hAlign: "Center" },
                { property: "Colour", width: "8rem", hAlign: "Center" },
                { property: "Class", width: "8rem", hAlign: "Center" },
                { property: "COO", width: "8rem", hAlign: "Center" },
                { property: "PurchasingGroup", width: "10rem", hAlign: "Center" },
                // Additional columns not in core metadata
                { property: "CompanyCode", width: "8rem", hAlign: "Center", fallbackLabel: "Company Code" },
                { property: "AvailableStock", width: "10rem", hAlign: "End", fallbackLabel: "Available Stock" },
                { property: "BaseUnit", width: "8rem", hAlign: "Center", fallbackLabel: "Base Unit" }
            ];
            
            // Try to get metadata for labels
            let oEntitySet, oEntityType;
            
            try {
                // For OData V2 models
                if (oModel.getServiceMetadata) {
                    const oMetadata = oModel.getServiceMetadata();
                    if (oMetadata && oMetadata.dataServices && oMetadata.dataServices.schema) {
                        const aSchemas = oMetadata.dataServices.schema;
                        const sEntitySetName = "ReadyToOrderMaterials";
                        
                        // Find entity set and type
                        for (let oSchema of aSchemas) {
                            if (oSchema.entityContainer && oSchema.entityContainer[0] && oSchema.entityContainer[0].entitySet) {
                                oEntitySet = oSchema.entityContainer[0].entitySet.find(es => es.name === sEntitySetName);
                                if (oEntitySet) {
                                    oEntityType = oSchema.entityType.find(et => et.name === oEntitySet.entityType.split('.').pop());
                                    break;
                                }
                            }
                        }
                        
                        if (oEntityType) {
                            console.log("📊 Found OData V2 entity type:", oEntityType.name);
                        }
                    }
                } else {
                    // Try OData V4 approach
                    const oMetaModel = oModel.getMetaModel();
                    if (oMetaModel) {
                        oEntitySet = oMetaModel.getODataEntitySet("ReadyToOrderMaterials");
                        if (oEntitySet) {
                            oEntityType = oMetaModel.getODataEntityType(oEntitySet.entityType);
                        }
                    }
                }
            } catch (oError) {
                console.warn("⚠️ Could not access metadata, using fallback labels:", oError.message);
            }
            
            // Build columns from configuration
            aColumnConfig.forEach((oColumnConfig, index) => {
                const sPropertyName = oColumnConfig.property;
                const sDisplayProperty = oColumnConfig.displayProperty || sPropertyName;
                
                // Find the property in metadata with safety checks
                let sLabel = oColumnConfig.fallbackLabel || sPropertyName;
                
                if (oEntityType) {
                    try {
                        let oProperty = null;
                        
                        // Handle both OData V2 and V4 property structures
                        if (oEntityType.property && Array.isArray(oEntityType.property)) {
                            oProperty = oEntityType.property.find(prop => prop && prop.name === sPropertyName);
                        } else if (oEntityType.properties) {
                            // Some metadata structures use 'properties' instead of 'property'
                            oProperty = oEntityType.properties[sPropertyName];
                        }
                        
                        if (oProperty) {
                            // Check for SAP annotations in different formats
                            const sSapLabel = oProperty["sap:label"] || 
                                            oProperty.extensions?.find(ext => ext.name === "label")?.value ||
                                            oProperty.label;
                            
                            if (sSapLabel) {
                                sLabel = sSapLabel;
                                console.log(`✅ Found metadata label for ${sPropertyName}: "${sLabel}"`);
                            } else {
                                console.log(`⚠️ No metadata label found for ${sPropertyName}, using fallback: "${sLabel}"`);
                            }
                        } else {
                            console.log(`⚠️ Property ${sPropertyName} not found in metadata, using fallback: "${sLabel}"`);
                        }
                    } catch (oError) {
                        console.warn(`⚠️ Error reading property ${sPropertyName} from metadata:`, oError.message);
                    }
                } else {
                    console.log(`⚠️ No entity type available, using fallback label for ${sPropertyName}: "${sLabel}"`);
                }
                
                // Create column
                try {
                    const oColumn = new Column({
                        width: oColumnConfig.width,
                        hAlign: oColumnConfig.hAlign,
                        label: new Label({ text: sLabel }),
                        template: new Text({ 
                            text: `{${sDisplayProperty}}`,
                            wrapping: false
                        }).addStyleClass("sapUiNoWrap")
                    });
                    
                    oTable.addColumn(oColumn);
                    console.log(`📋 Added column ${index + 1}: ${sLabel} (${sDisplayProperty})`);
                } catch (oError) {
                    console.error(`❌ Error creating column ${index + 1}:`, oError.message);
                }
            });
            
            console.log(`✅ Successfully created ${aColumnConfig.length} dynamic columns from metadata`);
        },

        /**
         * Build static columns as fallback when metadata is not available
         */
        _buildStaticColumns(oTable) {
            console.log("📋 Building static columns as fallback...");
            
            // Clear existing columns
            oTable.removeAllColumns();
            
            // Define static column configuration with hardcoded labels
            const aStaticColumns = [
                { label: "Material", property: "VariantMaterial", width: "12rem", hAlign: "Begin" },
                { label: "Brand", property: "Brand", width: "8rem", hAlign: "Center" },
                { label: "Receiving Plant", property: "ReceivingPlant", width: "8rem", hAlign: "Center" },
                { label: "Season", property: "Season", width: "8rem", hAlign: "Center" },
                { label: "Supplier Plant", property: "SupplierPlant", width: "8rem", hAlign: "Center" },
                { label: "Storage Location", property: "StorageLocation", width: "10rem", hAlign: "Center" },
                { label: "Size", property: "ColorSize", width: "6rem", hAlign: "Center" },
                { label: "Hierarchy Node", property: "MaterialHierarchyCategory", width: "12rem", hAlign: "Center" },
                { label: "Description", property: "MaterialDescription", width: "15rem", hAlign: "Begin" },
                { label: "Product Image", property: "ProductImgName", width: "12rem", hAlign: "Center" },
                { label: "Gender", property: "Gender", width: "8rem", hAlign: "Center" },
                { label: "Color", property: "Colour", width: "8rem", hAlign: "Center" },
                { label: "Class", property: "Class", width: "8rem", hAlign: "Center" },
                { label: "COO", property: "COO", width: "8rem", hAlign: "Center" },
                { label: "Purchasing Group", property: "PurchasingGroup", width: "10rem", hAlign: "Center" },
                { label: "Company Code", property: "CompanyCode", width: "8rem", hAlign: "Center" },
                { label: "Available Stock", property: "AvailableStock", width: "10rem", hAlign: "End" },
                { label: "Base Unit", property: "BaseUnit", width: "8rem", hAlign: "Center" }
            ];
            
            // Create static columns
            aStaticColumns.forEach((oColumnConfig, index) => {
                const oColumn = new Column({
                    width: oColumnConfig.width,
                    hAlign: oColumnConfig.hAlign,
                    label: new Label({ text: oColumnConfig.label }),
                    template: new Text({ 
                        text: `{${oColumnConfig.property}}`,
                        wrapping: false
                    }).addStyleClass("sapUiNoWrap")
                });
                
                oTable.addColumn(oColumn);
                console.log(`📋 Added static column ${index + 1}: ${oColumnConfig.label} (${oColumnConfig.property})`);
            });
            
            console.log(`✅ Successfully created ${aStaticColumns.length} static columns as fallback`);
        },

        /**
         * Override table selection methods to prevent disabled row selection
         */
        _overrideTableSelectionMethods(oTable) {
            const oController = this;
            
            // Store original methods
            const fnOriginalAddSelectionInterval = oTable.addSelectionInterval;
            const fnOriginalSetSelectionInterval = oTable.setSelectionInterval;
            const fnOriginalSelectAll = oTable.selectAll;
            
            // Override addSelectionInterval
            oTable.addSelectionInterval = function(iIndexFrom, iIndexTo) {
                for (let i = iIndexFrom; i <= iIndexTo; i++) {
                    if (oController._isRowDisabled(this, i)) {
                        console.log(`Blocked addSelectionInterval for disabled row: ${i}`);
                        MessageToast.show("Cannot select disabled rows. Another size variant of the same Supplier Plant, Receiver Plant, Generic Material, and Color is already selected.");
                        return this; // Return table instance to maintain fluent interface
                    }
                }
                return fnOriginalAddSelectionInterval.call(this, iIndexFrom, iIndexTo);
            };
            
            // Override setSelectionInterval
            oTable.setSelectionInterval = function(iIndexFrom, iIndexTo) {
                for (let i = iIndexFrom; i <= iIndexTo; i++) {
                    if (oController._isRowDisabled(this, i)) {
                        console.log(`Blocked setSelectionInterval for disabled row: ${i}`);
                        MessageToast.show("Cannot select disabled rows. Another size variant of the same Supplier Plant, Receiver Plant, Generic Material, and Color is already selected.");
                        return this;
                    }
                }
                return fnOriginalSetSelectionInterval.call(this, iIndexFrom, iIndexTo);
            };
            
            // Override selectAll to prevent selection of disabled rows
            oTable.selectAll = function() {
                const aEnabledIndices = [];
                const oBinding = this.getBinding("rows");
                if (oBinding) {
                    const aContexts = oBinding.getContexts();
                    aContexts.forEach((oContext, iIndex) => {
                        if (!oController._isRowDisabled(this, iIndex)) {
                            aEnabledIndices.push(iIndex);
                        }
                    });
                }
                
                // Select only enabled rows
                this.clearSelection();
                aEnabledIndices.forEach(iIndex => {
                    fnOriginalAddSelectionInterval.call(this, iIndex, iIndex);
                });
                
                return this;
            };
        },

        /**
         * Setup comprehensive click prevention for disabled rows
         */
        _setupClickPrevention(oTable) {
            // Prevent mouse interactions on disabled row selection cells
            oTable.attachBrowserEvent("mousedown", (oEvent) => {
                this._handleDisabledRowInteraction(oTable, oEvent);
            });
            
            oTable.attachBrowserEvent("mouseup", (oEvent) => {
                this._handleDisabledRowInteraction(oTable, oEvent);
            });
            
            oTable.attachBrowserEvent("click", (oEvent) => {
                this._handleDisabledRowInteraction(oTable, oEvent);
            });
        },

        /**
         * Handle interactions with disabled rows
         */
        _handleDisabledRowInteraction(oTable, oEvent) {
            const $target = $(oEvent.target);
            const $row = $target.closest('.sapUiTableRow');
            
            if ($row.length > 0) {
                const iRowIndex = $row.index();
                const iActualRowIndex = iRowIndex + oTable.getFirstVisibleRow();
                
                if (this._isRowDisabled(oTable, iActualRowIndex)) {
                    // Check if interaction is with selection cell or checkbox
                    const $selectionCell = $target.closest('.sapUiTableRowSelectionCell');
                    if ($selectionCell.length > 0) {
                        oEvent.preventDefault();
                        oEvent.stopPropagation();
                        oEvent.stopImmediatePropagation();
                        
                        if (oEvent.type === 'click') {
                            MessageToast.show("Cannot select this row. Another size variant of the same color and plant is already selected.");
                        }
                        return false;
                    }
                }
            }
        },

        /**
         * Refresh visual state for disabled rows after table updates
         */
        _refreshDisabledRowsVisualState(oTable) {
            // Use the new method that properly handles row virtualization
            setTimeout(() => {
                this._refreshAllVisibleRowStates(oTable);
            }, 100);
        },

        /**
         * Load TreeTable data - optimized for performance
         */
        loadTreeData() {
            console.log("📡 Loading TreeTable data...");
            
            const oTreeTable = this.byId("materialVariantsTree");
            if (!oTreeTable) {
                console.error("❌ TreeTable not found");
                return;
            }
            
            // Check if binding already exists (from XML)
            let oBinding = oTreeTable.getBinding("rows");
            
            if (oBinding) {
                console.log("✅ Using existing XML binding");
                
                // Add event handlers to existing binding
                oBinding.attachDataReceived((oEvent) => {
                    const oData = oEvent.getParameter("data");
                    const iCount = oData?.results?.length || 0;
                    
                    if (iCount === 0) {
                        // If no data, try refreshing binding
                        console.log("⚠️ No data received, refreshing binding...");
                        setTimeout(() => {
                            oBinding.refresh(true);
                        }, 500);
                    } else {
                        MessageToast.show(`TreeTable loaded with ${iCount} records`);
                        console.log(`✅ TreeTable loaded: ${iCount} records`);
                        
                        // Update leaf node drill states and filter empty level 2 nodes on initial data load
                        if (!this._bInitialDataLoaded && !this._bFilteringInProgress) {
                            this._bInitialDataLoaded = true;
                            setTimeout(() => {
                                // First update drill states for proper leaf node handling
                                this.updateLeafNodeDrillState();
                                // Then filter empty level 2 nodes
                                setTimeout(() => {
                                    this.filterEmptyLevel2Nodes();
                                }, 300);
                            }, 500);
                        }
                    }
                });
                
                oBinding.attachDataRequested(() => {
                    console.log("📡 TreeTable data requested...");
                });
                
                // Initial refresh to trigger data loading
                oBinding.refresh();
                
            } else {
                console.log("⚡ Creating new binding...");
                
                // First, test the OData service directly
                const oModel = this.getOwnerComponent().getModel();
                if (oModel) {
                    console.log("🔍 Testing OData service first...");
                    oModel.read("/PinnacleRTO", {
                        success: (oData) => {
                            console.log(`📊 OData test successful: ${oData.results?.length || 0} records`);
                            
                            if (oData.results && oData.results.length > 0) {
                                // Data exists, now create the TreeTable binding
                                this.createTreeTableBinding(oTreeTable);
                            } else {
                                MessageToast.show("No data available in PinnacleRTO");
                            }
                        },
                        error: (oError) => {
                            console.error("❌ OData test failed:", oError);
                            MessageToast.show("Failed to connect to OData service");
                        }
                    });
                } else {
                    console.error("❌ No OData model found");
                    MessageToast.show("OData model not available");
                }
            }
        },







        /**
         * Force clear all filters and refresh TreeTable binding
         */
        forceRefreshTreeTable() {
            console.log("🔄 Force refreshing TreeTable with clean state...");
            
            const oTreeTable = this.byId("materialVariantsTree");
            if (!oTreeTable) {
                console.error("❌ TreeTable not found");
                return;
            }
            
            const oBinding = oTreeTable.getBinding("rows");
            if (!oBinding) {
                console.error("❌ No binding found to refresh");
                return;
            }
            
            // Clear all filters
            console.log("🧹 Clearing all filters...");
            oBinding.filter([]);
            
            // Clear any sorters
            console.log("🧹 Clearing all sorters...");  
            oBinding.sort([]);
            
            // Force refresh with clean parameters
            console.log("🔄 Forcing clean refresh...");
            oBinding.refresh(true);
            
            MessageToast.show("TreeTable refreshed with clean state");
        },

        /**
         * Create TreeTable binding with proper configuration
         */
        createTreeTableBinding(oTreeTable) {
            console.log("🔗 Creating TreeTable binding...");
            
            try {
                oTreeTable.bindRows({
                    path: "/PinnacleRTO",
                    parameters: {
                        treeAnnotationProperties: {
                            hierarchyLevelFor: "HierarchyLevel",
                            hierarchyNodeFor: "NodeId",
                            hierarchyParentNodeFor: "ParentNodeId",
                            hierarchyDrillStateFor: "DrillState"
                        },
                        rootLevel: 1
                    },
                    events: {
                        dataReceived: (oEvent) => {
                            const oData = oEvent.getParameter("data");
                            const iCount = oData?.results?.length || 0;
                            
                            console.log(`📦 TreeTable binding received: ${iCount} records`);
                            
                            if (iCount === 0) {
                                console.log("⚠️ TreeTable binding got 0 records, trying alternative approach...");
                                
                                // Try without tree parameters first
                                setTimeout(() => {
                                    this.createSimpleBinding(oTreeTable);
                                }, 1000);
                            } else {
                                MessageToast.show(`TreeTable loaded with ${iCount} records`);
                                console.log(`✅ TreeTable successfully loaded: ${iCount} records`);
                                
                                // Filter out empty level 2 nodes only if not already done
                                if (!this._bInitialDataLoaded && !this._bFilteringInProgress) {
                                    this._bInitialDataLoaded = true;
                                    setTimeout(() => {
                                        this.filterEmptyLevel2Nodes();
                                    }, 500);
                                }
                            }
                        },
                        dataRequested: () => {
                            console.log("📡 TreeTable binding data requested...");
                        }
                    }
                });
                
                console.log("✅ TreeTable binding created");
                
            } catch (error) {
                console.error("❌ Error creating TreeTable binding:", error);
                MessageToast.show("Error creating TreeTable binding");
            }
        },

        /**
         * Create simple binding as fallback if tree binding fails
         */
        createSimpleBinding(oTreeTable) {
            console.log("🔄 Trying simple binding approach...");
            
            try {
                // Unbind first
                oTreeTable.unbindRows();
                
                // Create simple binding without tree parameters
                oTreeTable.bindRows({
                    path: "/PinnacleRTO",
                    events: {
                        dataReceived: (oEvent) => {
                            const oData = oEvent.getParameter("data");
                            const iCount = oData?.results?.length || 0;
                            
                            console.log(`📦 Simple binding received: ${iCount} records`);
                            
                            if (iCount > 0) {
                                MessageToast.show(`TreeTable loaded with ${iCount} records (simple binding)`);
                                console.log(`✅ Simple binding successful: ${iCount} records`);
                            } else {
                                MessageToast.show("No data available - check OData service");
                                console.log("❌ Even simple binding returned no data");
                            }
                        },
                        dataRequested: () => {
                            console.log("📡 Simple binding data requested...");
                        }
                    }
                });
                
                console.log("✅ Simple binding created");
                
            } catch (error) {
                console.error("❌ Error creating simple binding:", error);
            }
        },

        /**
         * Simple TreeTable binding refresh for performance
         */
        refreshTreeTable() {
            const oTreeTable = this.byId("materialVariantsTree");
            if (oTreeTable) {
                const oBinding = oTreeTable.getBinding("rows");
                if (oBinding) {
                    oBinding.refresh();
                    console.log("TreeTable refreshed");
                }
            }
        },

        /**
         * Filter out empty parent nodes (level 1 without level 2, level 2 without level 3)
         */
        filterEmptyLevel2Nodes() {
            // Prevent infinite loop
            if (this._bFilteringInProgress) {
                console.log("⚠️ Filtering already in progress, skipping...");
                return;
            }
            
            console.log("🔍 Filtering out empty parent nodes...");
            this._bFilteringInProgress = true;
            
            const oTreeTable = this.byId("materialVariantsTree");
            if (!oTreeTable) {
                console.error("TreeTable not found");
                this._bFilteringInProgress = false;
                return;
            }
            
            const oBinding = oTreeTable.getBinding("rows");
            if (!oBinding) {
                console.log("No binding found, will apply filter after binding is created");
                this._bFilteringInProgress = false;
                return;
            }
            
            // First, get all data to analyze the hierarchy
            const oModel = this.getOwnerComponent().getModel();
            if (!oModel) {
                console.error("OData model not found");
                return;
            }
            
            oModel.read("/PinnacleRTO", {
                success: (oData) => {
                    console.log(`📊 Analyzing ${oData.results?.length || 0} records for empty parent nodes`);
                    
                    if (!oData.results) {
                        console.log("No data results found");
                        return;
                    }
                    
                    // Group data by NodeId to find parent-child relationships
                    const nodeMap = {};
                    const level1NodesWithChildren = new Set();
                    const level2NodesWithChildren = new Set();
                    
                    // First pass: create node map
                    oData.results.forEach(item => {
                        nodeMap[item.NodeId] = item;
                    });
                    
                    // Second pass: find parent nodes that have children
                    oData.results.forEach(item => {
                        if (item.HierarchyLevel === 2 && item.ParentNodeId) {
                            level1NodesWithChildren.add(item.ParentNodeId);
                        }
                        if (item.HierarchyLevel === 3 && item.ParentNodeId) {
                            level2NodesWithChildren.add(item.ParentNodeId);
                        }
                    });
                    
                    console.log(`Found ${level1NodesWithChildren.size} level 1 nodes with children`);
                    console.log(`Found ${level2NodesWithChildren.size} level 2 nodes with children`);
                    
                    // Create filters to exclude empty parent nodes
                    const aFilters = [];
                    
                    // Include level 1 nodes only if they have level 2 children
                    const aLevel1Filters = [];
                    level1NodesWithChildren.forEach(nodeId => {
                        aLevel1Filters.push(new Filter("NodeId", FilterOperator.EQ, nodeId));
                    });
                    
                    if (aLevel1Filters.length > 0) {
                        const oLevel1Filter = new Filter({
                            filters: [
                                new Filter("HierarchyLevel", FilterOperator.EQ, 1),
                                new Filter({
                                    filters: aLevel1Filters,
                                    and: false // OR condition for node IDs
                                })
                            ],
                            and: true // AND condition between level and node IDs
                        });
                        aFilters.push(oLevel1Filter);
                    }
                    
                    // Include level 2 nodes only if they have level 3 children
                    const aLevel2Filters = [];
                    level2NodesWithChildren.forEach(nodeId => {
                        aLevel2Filters.push(new Filter("NodeId", FilterOperator.EQ, nodeId));
                    });
                    
                    if (aLevel2Filters.length > 0) {
                        const oLevel2Filter = new Filter({
                            filters: [
                                new Filter("HierarchyLevel", FilterOperator.EQ, 2),
                                new Filter({
                                    filters: aLevel2Filters,
                                    and: false // OR condition for node IDs
                                })
                            ],
                            and: true // AND condition between level and node IDs
                        });
                        aFilters.push(oLevel2Filter);
                    }
                    
                    // Include all level 3 nodes (leaf nodes)
                    aFilters.push(new Filter("HierarchyLevel", FilterOperator.EQ, 3));
                    
                    // Combine all filters with OR
                    const oCombinedFilter = new Filter({
                        filters: aFilters,
                        and: false
                    });
                    
                    // Apply the filter
                    try {
                        oBinding.filter([oCombinedFilter], "Application");
                        const emptyLevel1Count = oData.results.filter(item => 
                            item.HierarchyLevel === 1 && !level1NodesWithChildren.has(item.NodeId)
                        ).length;
                        const emptyLevel2Count = oData.results.filter(item => 
                            item.HierarchyLevel === 2 && !level2NodesWithChildren.has(item.NodeId)
                        ).length;
                        
                        console.log(`✅ Applied filter to hide ${emptyLevel1Count} empty level 1 nodes and ${emptyLevel2Count} empty level 2 nodes`);
                        
                        MessageToast.show("Filtered out empty parent nodes");
                        
                    } catch (error) {
                        console.error("Error applying level 2 filter:", error);
                        MessageToast.show("Error applying filter: " + error.message);
                    }
                    
                    // Reset filtering flag
                    this._bFilteringInProgress = false;
                },
                error: (oError) => {
                    console.error("Error reading data for parent node filtering:", oError);
                    MessageToast.show("Error analyzing data for filtering");
                    // Reset filtering flag on error
                    this._bFilteringInProgress = false;
                }
            });
        },

        /**
         * Clear parent node filters and show all nodes
         */
        clearLevel2NodeFilter() {
            console.log("🧹 Clearing parent node filters...");
            
            const oTreeTable = this.byId("materialVariantsTree");
            if (!oTreeTable) {
                console.error("TreeTable not found");
                return;
            }
            
            const oBinding = oTreeTable.getBinding("rows");
            if (!oBinding) {
                console.log("No binding found");
                return;
            }
            
            try {
                // Clear all application filters
                oBinding.filter([], "Application");
                console.log("✅ Parent node filters cleared");
                MessageToast.show("All nodes displayed");
                
                // Reset flags
                this._bFilteringInProgress = false;
                
            } catch (error) {
                console.error("Error clearing parent node filters:", error);
                MessageToast.show("Error clearing filters");
                this._bFilteringInProgress = false;
            }
        },

        /**
         * Apply initial filters after a short delay
         */
        applyInitialFilters() {
            console.log("Applying initial filters...");
            
            const oTreeTable = this.byId("materialVariantsTree");
            if (!oTreeTable) {
                console.error("TreeTable not found");
                return;
            }
            
            const oBinding = oTreeTable.getBinding("rows");
            if (!oBinding) {
                console.log("No binding found yet, will apply filters after binding is created");
                return;
            }
            
            // Delay filter application to ensure binding is ready
            setTimeout(() => {
                // Example: Filter to show only specific materials
                const aFilters = [
                    new Filter("Material", FilterOperator.Contains, "100"),
                    new Filter("Material", FilterOperator.Contains, "200")
                ];
                
                try {
                    oBinding.filter(aFilters, "Application");
                    MessageToast.show("Initial filters applied");
                } catch (error) {
                    console.error("Error applying initial filters:", error);
                    MessageToast.show("Error applying initial filters: " + error.message);
                }
            }, 500);
        },

        /**
         * Toggle showing/hiding empty parent nodes (level 1 and level 2)
         */
        onToggleEmptyParents() {
            // Check current filter state by looking at the binding
            const oTreeTable = this.byId("materialVariantsTree");
            if (!oTreeTable) {
                console.error("TreeTable not found");
                return;
            }
            
            const oBinding = oTreeTable.getBinding("rows");
            if (!oBinding) {
                console.log("No binding found");
                return;
            }
            
            // Check if we currently have parent node filters applied
            const aCurrentFilters = oBinding.getFilters("Application");
            const bHasParentFilters = aCurrentFilters && aCurrentFilters.length > 0;
            
            if (bHasParentFilters) {
                // Currently filtered - show all nodes
                this.clearLevel2NodeFilter();
                MessageToast.show("Showing all nodes including empty parents");
            } else {
                // Currently showing all - filter empty parent nodes
                this.filterEmptyLevel2Nodes();
            }
        },

        /**
         * Update DrillState for leaf nodes to prevent expansion
         */
        updateLeafNodeDrillState() {
            console.log("🍃 Updating DrillState for leaf nodes...");
            
            const oTreeTable = this.byId("materialVariantsTree");
            if (!oTreeTable) {
                console.error("TreeTable not found");
                return;
            }
            
            const oBinding = oTreeTable.getBinding("rows");
            if (!oBinding) {
                console.log("No binding found");
                return;
            }
            
            // Get the OData model to read all data
            const oModel = this.getOwnerComponent().getModel();
            if (!oModel) {
                console.error("OData model not found");
                return;
            }
            
            oModel.read("/PinnacleRTO", {
                success: (oData) => {
                    if (!oData.results) {
                        console.log("No data results found");
                        return;
                    }
                    
                    console.log(`📊 Analyzing ${oData.results.length} records for leaf node drill states`);
                    
                    // Find all parent nodes and their children
                    const parentChildMap = new Map();
                    
                    // Group nodes by their parent
                    oData.results.forEach(item => {
                        if (item.ParentNodeId) {
                            if (!parentChildMap.has(item.ParentNodeId)) {
                                parentChildMap.set(item.ParentNodeId, []);
                            }
                            parentChildMap.get(item.ParentNodeId).push(item);
                        }
                    });
                    
                    // Update drill state for nodes that have no children
                    let updatedCount = 0;
                    oData.results.forEach(item => {
                        const hasChildren = parentChildMap.has(item.NodeId);
                        
                        if (!hasChildren && item.DrillState !== "leaf") {
                            // This node has no children, it should be a leaf
                            const sPath = oModel.createKey("/PinnacleRTO", {
                                NodeId: item.NodeId,
                                HierarchyLevel: item.HierarchyLevel
                            });
                            
                            // Update the model to set DrillState to "leaf"
                            try {
                                oModel.setProperty(sPath + "/DrillState", "leaf");
                                updatedCount++;
                            } catch (error) {
                                console.warn(`Could not update DrillState for node ${item.NodeId}:`, error);
                            }
                        } else if (hasChildren && (item.DrillState === "leaf" || !item.DrillState)) {
                            // This node has children, it should be expandable
                            const sPath = oModel.createKey("/PinnacleRTO", {
                                NodeId: item.NodeId,
                                HierarchyLevel: item.HierarchyLevel
                            });
                            
                            try {
                                oModel.setProperty(sPath + "/DrillState", "collapsed");
                                updatedCount++;
                            } catch (error) {
                                console.warn(`Could not update DrillState for node ${item.NodeId}:`, error);
                            }
                        }
                    });
                    
                    console.log(`✅ Updated DrillState for ${updatedCount} nodes`);
                    
                    if (updatedCount > 0) {
                        // Refresh the binding to reflect the changes
                        setTimeout(() => {
                            oBinding.refresh();
                        }, 100);
                        
                        MessageToast.show(`Updated ${updatedCount} nodes - leaf nodes are no longer expandable`);
                    }
                },
                error: (oError) => {
                    console.error("Error reading data for leaf node drill state update:", oError);
                }
            });
        },

        /**
         * Clean up resources when controller is destroyed
         */
        onExit() {
            console.log("Stock Transfer Order controller exiting - cleaning up resources");
            
            // Clean up auto-refresh functionality
            this._cleanupAutoRefresh();
            
            // Clean up other resources if needed
            if (this.oViewModel) {
                this.oViewModel.destroy();
                this.oViewModel = null;
            }
            
            console.log("Controller cleanup completed");
        }

    });
});