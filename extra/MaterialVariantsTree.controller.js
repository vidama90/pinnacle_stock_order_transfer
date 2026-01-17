sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/m/MessageBox",
    "sap/m/MessageToast",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator",
    "sap/ui/core/routing/History",
    "sap/ui/model/json/JSONModel"
], (Controller, MessageBox, MessageToast, Filter, FilterOperator, History, JSONModel) => {
    "use strict";

    return Controller.extend("com.atg.mda.seasonupload.controller.MaterialVariantsTree", {

        onInit() {
            console.log("MaterialVariantsTree controller initialized");
            
            // Get the main OData model
            this.oMainModel = this.getOwnerComponent().getModel();
            
            // Initialize tree table
            this.initializeTreeTable();
            
            // Load initial data and debug
            this.loadAndDebugData();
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
                console.log(`🔲 Custom checkbox ${bSelected ? 'selected' : 'deselected'}: ${oData.VariantMaterial}`);
                
                // Update the Selected property in the model
                oContext.getModel().setProperty(oContext.getPath() + "/Selected", bSelected);
                
                // Get count of selected items
                const aAllData = oContext.getModel().getProperty("/MaterialVariantsTree") || [];
                const iSelectedCount = aAllData.filter(item => item.Selected).length;
                
                MessageToast.show(`${iSelectedCount} material(s) selected`);
            }
        },

        /**
         * Get all selected leaf nodes
         */
        getSelectedMaterials() {
            const oModel = this.getOwnerComponent().getModel();
            const aAllData = oModel.getProperty("/MaterialVariantsTree") || [];
            
            const aSelected = aAllData.filter(item => {
                const iLevel = parseInt(item.HierarchyLevel);
                return item.Selected && (iLevel >= 3 || item.DrillState === "leaf");
            });
            
            console.log("📋 Selected materials:", aSelected);
            return aSelected;
        },

        /**
         * Button handler to show selected materials
         */
        onGetSelectedMaterials() {
            const aSelected = this.getSelectedMaterials();
            
            if (aSelected.length === 0) {
                MessageToast.show("No materials selected");
                return;
            }
            
            const sMessage = `Selected ${aSelected.length} materials:\n` +
                           aSelected.map(item => `• ${item.VariantMaterial} - ${item.MaterialDescription}`).join('\n');
            
            MessageBox.information(sMessage, {
                title: "Selected Material Variants",
                styleClass: "sapUiSizeCompact"
            });
        },

        /**
         * Load data and debug binding issues
         */
        loadAndDebugData() {
            console.log("🔍 Debugging MaterialVariantsTree data...");
            
            const oModel = this.getOwnerComponent().getModel();
            
            // Check if model exists
            if (!oModel) {
                console.error("❌ No OData model found!");
                MessageBox.error("No OData model configured");
                return;
            }
            
            console.log("✅ OData model found:", oModel.sServiceUrl);
            
            // Try to read MaterialVariantsTree entity
            oModel.read("/MaterialVariantsTree", {
                success: (oData) => {
                    console.log("✅ MaterialVariantsTree data loaded:", oData);
                    console.log("📊 Record count:", oData.results?.length || 0);
                    
                    if (!oData.results || oData.results.length === 0) {
                        MessageBox.information("No material variants data found. Please ensure data exists in the backend.");
                    } else {
                        console.log("📋 Sample record structure:", JSON.stringify(oData.results[0], null, 2));
                        console.log("📋 First 3 records:", oData.results.slice(0, 3));
                        
                        // Check for required hierarchy fields
                        const oSample = oData.results[0];
                        const hasHierarchyFields = oSample.hasOwnProperty('HierarchyLevel') && 
                                                  oSample.hasOwnProperty('NodeId') && 
                                                  oSample.hasOwnProperty('ParentNodeId') && 
                                                  oSample.hasOwnProperty('DrillState');
                        
                        console.log("🌳 Has hierarchy fields:", hasHierarchyFields);
                        console.log("🔍 Available fields:", Object.keys(oSample));
                        
                        // Analyze hierarchy structure
                        this.analyzeHierarchyStructure(oData.results);
                        
                        MessageToast.show(`Loaded ${oData.results.length} records with hierarchy - forcing refresh`);
                    }
                },
                error: (oError) => {
                    console.error("❌ Error loading MaterialVariantsTree:", oError);
                    const sErrorMsg = oError.responseJSON?.error?.message?.value || "Failed to load data";
                    MessageBox.error(`Data Loading Error: ${sErrorMsg}`);
                }
            });
        },

        /**
         * Initialize the tree table with default settings
         */
        initializeTreeTable() {
            const oTreeTable = this.byId("materialVariantsTree");
            
            if (oTreeTable) {
                // Set row count for better performance
                //oTreeTable.setVisibleRowCount(10);
                
                // Enable tree binding
                oTreeTable.setEnableSelectAll(false);
                
                // Add event handlers for debugging
                const oBinding = oTreeTable.getBinding("rows");
                if (oBinding) {
                    oBinding.attachDataReceived((oEvent) => {
                        const oData = oEvent.getParameter("data");
                        console.log("🌳 Tree data received:", oData);
                        console.log("📊 Tree records count:", oData?.results?.length || 0);
                    });
                    
                    oBinding.attachDataRequested(() => {
                        console.log("📡 Tree data requested...");
                    });
                }
                
                console.log("✅ Tree table initialized successfully");
            } else {
                console.error("❌ Tree table not found!");
            }
        },

        /**
         * Apply filters to the tree table
         */
        onApplyFilters() {
            const oTreeTable = this.byId("materialVariantsTree");
            const oBinding = oTreeTable.getBinding("rows");
            
            if (!oBinding) {
                MessageToast.show("No data binding found");
                return;
            }

            const aFilters = this.buildFilters();
            
            console.log("🔍 Applying filters:", aFilters);
            
            oBinding.filter(aFilters);
            
            MessageToast.show(`Filters applied (${aFilters.length} active)`);
        },

        /**
         * Build filter array from input fields
         */
        buildFilters() {
            const aFilters = [];
            
            // Brand filter
            const sBrand = this.byId("brandFilter").getValue();
            if (sBrand) {
                aFilters.push(new Filter("Brand", FilterOperator.Contains, sBrand));
            }
            
            // Season filter
            const sSeason = this.byId("seasonFilter").getValue();
            if (sSeason) {
                aFilters.push(new Filter("Season", FilterOperator.Contains, sSeason));
            }
            
            // Material filter
            const sMaterial = this.byId("materialFilter").getValue();
            if (sMaterial) {
                aFilters.push(new Filter("VariantMaterial", FilterOperator.Contains, sMaterial));
            }
            
            return aFilters;
        },

        /**
         * Clear all filters
         */
        onClearFilters() {
            // Clear input fields
            this.byId("brandFilter").setValue("");
            this.byId("seasonFilter").setValue("");
            this.byId("materialFilter").setValue("");
            
            // Clear table filters
            const oTreeTable = this.byId("materialVariantsTree");
            const oBinding = oTreeTable.getBinding("rows");
            
            if (oBinding) {
                oBinding.filter([]);
                console.log("🧹 All filters cleared");
                MessageToast.show("Filters cleared");
            }
        },

        /**
         * Debug data loading and binding
         */
        onDebugData() {
            console.log("🔧 === DEBUG DATA LOADING ===");
            
            const oTreeTable = this.byId("materialVariantsTree");
            const oModel = this.getOwnerComponent().getModel();
            
            console.log("📊 Tree Table:", oTreeTable);
            console.log("🔗 Model:", oModel);
            console.log("🌍 Service URL:", oModel?.sServiceUrl);
            
            if (oTreeTable) {
                const oBinding = oTreeTable.getBinding("rows");
                console.log("🔗 Binding:", oBinding);
                console.log("📋 Binding Path:", oBinding?.getPath());
                console.log("🎯 Binding Context:", oBinding?.getContext());
                console.log("📏 Row Count:", oTreeTable.getRows().length);
                console.log("👁️ Visible Row Count:", oTreeTable.getVisibleRowCount());
                
                // Try to refresh the binding
                if (oBinding) {
                    console.log("🔄 Refreshing binding...");
                    oBinding.refresh();
                    MessageToast.show("Binding refreshed - check console for details");
                }
            }
            
            // Also try direct entity read again
            this.loadAndDebugData();
            
            // Check if we should create test data or fallback to flat display
            this.checkDataStructure();
        },

        /**
         * Analyze the hierarchy structure of the data
         */
        analyzeHierarchyStructure(aData) {
            console.log("🔍 === HIERARCHY ANALYSIS ===");
            
            // Group by hierarchy level
            const levelGroups = aData.reduce((acc, item) => {
                const level = item.HierarchyLevel;
                if (!acc[level]) acc[level] = [];
                acc[level].push(item);
                return acc;
            }, {});
            
            console.log("📊 Records by level:", Object.keys(levelGroups).map(level => `Level ${level}: ${levelGroups[level].length} records`));
            
            // Show sample from each level
            Object.keys(levelGroups).forEach(level => {
                console.log(`📋 Level ${level} sample:`, {
                    NodeId: levelGroups[level][0].NodeId,
                    ParentNodeId: levelGroups[level][0].ParentNodeId,
                    DrillState: levelGroups[level][0].DrillState,
                    Material: levelGroups[level][0].VariantMaterial,
                    Brand: levelGroups[level][0].Brand
                });
            });
            
            // Check for parent-child relationships
            const parentIds = new Set(aData.map(item => item.NodeId));
            const childParentIds = new Set(aData.filter(item => item.ParentNodeId).map(item => item.ParentNodeId));
            console.log("👨‍👩‍👧‍👦 Parent-child relationships:", Array.from(childParentIds).filter(id => parentIds.has(id)).length);
            
            // Force tree table refresh
            this.forceTreeTableRefresh();
        },

        /**
         * Force refresh the tree table binding
         */
        forceTreeTableRefresh() {
            console.log("🔄 Forcing tree table refresh...");
            
            const oTreeTable = this.byId("materialVariantsTree");
            
            if (oTreeTable) {
                // Try multiple approaches to get the tree to display
                
                // 1. First try a simple refresh
                const oBinding = oTreeTable.getBinding("rows");
                if (oBinding) {
                    console.log("🔄 Attempting binding refresh...");
                    oBinding.refresh(true);
                }
                
                // 2. Try rebinding with explicit settings
                setTimeout(() => {
                    console.log("🔄 Rebinding tree table...");
                    oTreeTable.unbindRows();
                    
                    oTreeTable.bindRows({
                        path: '/MaterialVariantsTree',
                        parameters: {
                            treeAnnotationProperties: {
                                hierarchyLevelFor: 'HierarchyLevel',
                                hierarchyNodeFor: 'NodeId',
                                hierarchyParentNodeFor: 'ParentNodeId',
                                hierarchyDrillStateFor: 'DrillState'
                            },
                            // numberOfExpandedLevels: 2, // Removed for manual expansion only
                            countMode: "Request"
                        }
                    });
                    
                    console.log("✅ Tree table rebound with fresh binding");
                    
                    // 3. Force a layout refresh
                    setTimeout(() => {
                        oTreeTable.invalidate();
                        console.log("🎨 Tree table invalidated for re-rendering");
                        
                        // 4. Check if rows are now visible
                        setTimeout(() => {
                            const iRowCount = oTreeTable.getRows().length;
                            const iVisibleRowCount = oTreeTable.getVisibleRowCount();
                            console.log(`📊 After refresh - Rows: ${iRowCount}, Visible: ${iVisibleRowCount}`);
                            
                            if (iRowCount === 0) {
                                console.log("⚠️ Still no rows visible - trying alternative approach");
                                this.tryAlternativeBinding();
                            } else {
                                console.log("✅ Tree table now showing data!");
                                
                                // Check if it's displaying as tree or flat
                                this.checkTreeStructure();
                                MessageToast.show("Data loaded - checking tree structure...");
                            }
                        }, 1000);
                    }, 300);
                }, 500);
            }
        },

        /**
         * Try alternative binding approach if standard tree binding fails
         */
        tryAlternativeBinding() {
            console.log("🔧 Trying alternative binding approach...");
            
            const oTreeTable = this.byId("materialVariantsTree");
            
            // Try without tree-specific parameters first
            oTreeTable.unbindRows();
            oTreeTable.bindRows({
                path: '/MaterialVariantsTree'
            });
            
            console.log("🔄 Bound as regular table first...");
            
            // Then apply tree binding after a delay
            setTimeout(() => {
                oTreeTable.unbindRows();
                oTreeTable.bindRows({
                    path: '/MaterialVariantsTree',
                    parameters: {
                        treeAnnotationProperties: {
                            hierarchyLevelFor: 'HierarchyLevel',
                            hierarchyNodeFor: 'NodeId',
                            hierarchyParentNodeFor: 'ParentNodeId',
                            hierarchyDrillStateFor: 'DrillState'
                        },
                        // numberOfExpandedLevels: 1 // Removed for manual expansion only
                    }
                });
                console.log("✅ Applied tree binding after regular binding");
            }, 1000);
        },

        /**
         * Check data structure and handle accordingly
         */
        checkDataStructure() {
            const oModel = this.getOwnerComponent().getModel();
            
            oModel.read("/MaterialVariantsTree", {
                success: (oData) => {
                    if (!oData.results || oData.results.length === 0) {
                        MessageBox.confirm(
                            "No data found in MaterialVariantsTree entity. Would you like to create some test data to see the tree structure?",
                            {
                                title: "No Data Found",
                                onClose: (sAction) => {
                                    if (sAction === MessageBox.Action.OK) {
                                        this.createTestData();
                                    }
                                }
                            }
                        );
                    } else {
                        // Check if data has hierarchy structure
                        const oSample = oData.results[0];
                        const hasHierarchyFields = oSample.hasOwnProperty('HierarchyLevel') && 
                                                  oSample.hasOwnProperty('NodeId') && 
                                                  oSample.hasOwnProperty('ParentNodeId') && 
                                                  oSample.hasOwnProperty('DrillState');
                        
                        if (!hasHierarchyFields) {
                            MessageBox.confirm(
                                `Found ${oData.results.length} records, but they don't have hierarchy fields (HierarchyLevel, NodeId, ParentNodeId, DrillState). Would you like to display them as a flat table instead?`,
                                {
                                    title: "Non-Hierarchical Data",
                                    onClose: (sAction) => {
                                        if (sAction === MessageBox.Action.OK) {
                                            this.displayAsFlatTable();
                                        }
                                    }
                                }
                            );
                        } else {
                            // Data has hierarchy fields - analyze and refresh
                            console.log("✅ Data has proper hierarchy structure - analyzing...");
                            this.analyzeHierarchyStructure(oData.results);
                        }
                    }
                },
                error: (oError) => {
                    console.log("Entity read failed, might need test data");
                }
            });
        },

        /**
         * Create test hierarchical data for demonstration
         */
        createTestData() {
            console.log("🎭 Creating test data for MaterialVariantsTree...");
            
            // Create a JSON model with test data
            const oTestData = {
                MaterialVariantsTree: [
                    // Level 0 - Root Brand
                    {
                        HierarchyLevel: 0,
                        NodeId: "BRAND001",
                        ParentNodeId: "",
                        DrillState: "expanded",
                        Brand: "Nike",
                        Season: "",
                        VariantMaterial: "Nike Brand",
                        MaterialDescription: "Nike Athletic Brand",
                        Colour: "",
                        ColorSize: "",
                        Gender: "",
                        Plant: "",
                        StorageLocation: "",
                        Class: "",
                        COO: ""
                    },
                    // Level 1 - Season under Brand
                    {
                        HierarchyLevel: 1,
                        NodeId: "SEASON001",
                        ParentNodeId: "BRAND001",
                        DrillState: "expanded",
                        Brand: "Nike",
                        Season: "S24",
                        VariantMaterial: "Summer 2024",
                        MaterialDescription: "Nike Summer 2024 Collection",
                        Colour: "",
                        ColorSize: "",
                        Gender: "",
                        Plant: "",
                        StorageLocation: "",
                        Class: "",
                        COO: ""
                    },
                    // Level 2 - Materials under Season
                    {
                        HierarchyLevel: 2,
                        NodeId: "MAT001",
                        ParentNodeId: "SEASON001",
                        DrillState: "leaf",
                        Brand: "Nike",
                        Season: "S24",
                        VariantMaterial: "AIR-MAX-001",
                        MaterialDescription: "Nike Air Max Sneakers",
                        Colour: "White",
                        ColorSize: "42",
                        Gender: "Unisex",
                        Plant: "1000",
                        StorageLocation: "A001",
                        Class: "Footwear",
                        COO: "Vietnam"
                    },
                    {
                        HierarchyLevel: 2,
                        NodeId: "MAT002",
                        ParentNodeId: "SEASON001",
                        DrillState: "leaf",
                        Brand: "Nike",
                        Season: "S24",
                        VariantMaterial: "AIR-MAX-002",
                        MaterialDescription: "Nike Air Max Sneakers",
                        Colour: "Black",
                        ColorSize: "40",
                        Gender: "Unisex",
                        Plant: "1000",
                        StorageLocation: "A001",
                        Class: "Footwear",
                        COO: "Vietnam"
                    },
                    // Another brand
                    {
                        HierarchyLevel: 0,
                        NodeId: "BRAND002",
                        ParentNodeId: "",
                        DrillState: "expanded",
                        Brand: "Adidas",
                        Season: "",
                        VariantMaterial: "Adidas Brand",
                        MaterialDescription: "Adidas Athletic Brand",
                        Colour: "",
                        ColorSize: "",
                        Gender: "",
                        Plant: "",
                        StorageLocation: "",
                        Class: "",
                        COO: ""
                    },
                    {
                        HierarchyLevel: 1,
                        NodeId: "SEASON002",
                        ParentNodeId: "BRAND002",
                        DrillState: "expanded",
                        Brand: "Adidas",
                        Season: "W24",
                        VariantMaterial: "Winter 2024",
                        MaterialDescription: "Adidas Winter 2024 Collection",
                        Colour: "",
                        ColorSize: "",
                        Gender: "",
                        Plant: "",
                        StorageLocation: "",
                        Class: "",
                        COO: ""
                    },
                    {
                        HierarchyLevel: 2,
                        NodeId: "MAT003",
                        ParentNodeId: "SEASON002",
                        DrillState: "leaf",
                        Brand: "Adidas",
                        Season: "W24",
                        VariantMaterial: "ULTRA-BOOST-001",
                        MaterialDescription: "Adidas Ultra Boost Running Shoes",
                        Colour: "Grey",
                        ColorSize: "43",
                        Gender: "Men",
                        Plant: "2000",
                        StorageLocation: "B001",
                        Class: "Footwear",
                        COO: "Germany"
                    }
                ]
            };
            
            // Create a JSON model and set it to the view
            const oJsonModel = new JSONModel(oTestData);
            this.getView().setModel(oJsonModel, "testData");
            
            // Rebind the tree table to use test data
            const oTreeTable = this.byId("materialVariantsTree");
            oTreeTable.unbindRows();
            
            oTreeTable.bindRows({
                path: "testData>/MaterialVariantsTree",
                parameters: {
                    treeAnnotationProperties: {
                        hierarchyLevelFor: 'HierarchyLevel',
                        hierarchyNodeFor: 'NodeId',
                        hierarchyParentNodeFor: 'ParentNodeId',
                        hierarchyDrillStateFor: 'DrillState'
                    },
                    // numberOfExpandedLevels: 2 // Removed for manual expansion only
                }
            });
            
            console.log("✅ Test data created and bound to tree table");
            MessageToast.show("Test data created! You should now see a hierarchical tree structure.");
        },

        /**
         * Display data as a flat table when hierarchy fields are missing
         */
        displayAsFlatTable() {
            console.log("📋 Displaying data as flat table...");
            
            const oTreeTable = this.byId("materialVariantsTree");
            
            // Rebind without tree parameters
            oTreeTable.unbindRows();
            oTreeTable.bindRows({
                path: "/MaterialVariantsTree"
                // No tree parameters - will display as flat table
            });
            
            // Update panel title to reflect flat display
            const oPanel = oTreeTable.getParent();
            if (oPanel && oPanel.setHeaderText) {
                oPanel.setHeaderText("Material Variants (Flat View)");
            }
            
            console.log("✅ Data bound as flat table");
            MessageToast.show("Data displayed as flat table since hierarchy fields are missing");
        },

        /**
         * Force display as flat table (user button)
         */
        onShowFlatTable() {
            console.log("👤 User requested flat table display");
            this.displayAsFlatTable();
        },

        /**
         * Manual refresh tree button
         */
        onRefreshTree() {
            console.log("👤 User requested manual tree refresh");
            MessageToast.show("Refreshing tree table...");
            this.forceTreeTableRefresh();
        },

        /**
         * Get selected material variants
         */
        onGetSelected() {
            const oTable = this.byId("materialVariantsTree");
            const aSelectedIndices = oTable.getSelectedIndices();
            
            if (aSelectedIndices.length === 0) {
                MessageToast.show("No materials selected");
                return;
            }
            
            const aSelectedMaterials = [];
            
            aSelectedIndices.forEach(iIndex => {
                const oContext = oTable.getContextByIndex(iIndex);
                if (oContext) {
                    const oData = oContext.getObject();
                    aSelectedMaterials.push({
                        NodeId: oData.NodeId,
                        VariantMaterial: oData.VariantMaterial,
                        MaterialDescription: oData.MaterialDescription,
                        Brand: oData.Brand,
                        Season: oData.Season,
                        Colour: oData.Colour,
                        ColorSize: oData.ColorSize,
                        Gender: oData.Gender,
                        Plant: oData.Plant,
                        StorageLocation: oData.StorageLocation,
                        Class: oData.Class,
                        COO: oData.COO
                    });
                }
            });
            
            console.log("� Selected Materials:", aSelectedMaterials);
            
            // Show selection details
            const sMessage = `Selected ${aSelectedMaterials.length} materials:\n` +
                           aSelectedMaterials.map(item => `• ${item.VariantMaterial} - ${item.MaterialDescription}`).join('\n');
            
            MessageBox.information(sMessage, {
                title: "Selected Material Variants",
                styleClass: "sapUiSizeCompact"
            });
        },

        /**
         * Manual fix tree structure button
         */
        onFixTreeStructure() {
            console.log("👤 User requested tree structure fix");
            MessageToast.show("Fixing tree structure...");
            this.checkTreeStructure();
        },

        /**
         * Display only leaf nodes (level 3 - actual materials)
         */
        onShowLeafNodesOnly() {
            console.log("🍃 Displaying only leaf nodes (actual materials)");
            
            const oTreeTable = this.byId("materialVariantsTree");
            
            // Create filter for leaf nodes only (level 3)
            const oLeafFilter = new Filter("HierarchyLevel", FilterOperator.EQ, 3);
            
            // Unbind and rebind as flat table with filter
            oTreeTable.unbindRows();
            oTreeTable.bindRows({
                path: "/MaterialVariantsTree",
                filters: [oLeafFilter]
                // No tree parameters - display as flat table
            });
            
            // Update panel title
            const oPanel = oTreeTable.getParent();
            if (oPanel && oPanel.setHeaderText) {
                oPanel.setHeaderText("Material Variants (Leaf Nodes Only)");
            }
            
            console.log("✅ Displaying only leaf nodes (level 3 materials)");
            MessageToast.show("Showing only actual material variants (leaf nodes)");
        },

        /**
         * Check if tree structure is properly displayed
         */
        checkTreeStructure() {
            console.log("🌳 === CHECKING TREE STRUCTURE DISPLAY ===");
            
            const oTreeTable = this.byId("materialVariantsTree");
            const aRows = oTreeTable.getRows();
            
            console.log("📊 Total rendered rows:", aRows.length);
            
            // Check if rows have tree indentation/expansion
            let iTreeRows = 0;
            let iExpandableRows = 0;
            
            aRows.forEach((oRow, index) => {
                const oContext = oRow.getBindingContext();
                if (oContext) {
                    const oData = oContext.getObject();
                    const sLevel = oData.HierarchyLevel;
                    const sNodeId = oData.NodeId;
                    const sDrillState = oData.DrillState;
                    
                    console.log(`📋 Row ${index}: Level ${sLevel}, Node: ${sNodeId}, DrillState: ${sDrillState}`);
                    
                    if (sLevel > 1) iTreeRows++;
                    if (sDrillState === "expanded" || sDrillState === "collapsed") iExpandableRows++;
                }
            });
            
            console.log(`🌲 Tree structure analysis: ${iTreeRows} child rows, ${iExpandableRows} expandable rows`);
            
            // Check if tree table is actually in tree mode
            const oBinding = oTreeTable.getBinding("rows");
            if (oBinding && oBinding.isTreeBinding && oBinding.isTreeBinding()) {
                console.log("✅ Tree binding is active");
            } else {
                console.log("❌ Tree binding is NOT active - displaying as flat table");
                console.log("🔧 Attempting to fix tree binding...");
                this.fixTreeBinding();
            }
        },

        /**
         * Fix tree binding when it's not working properly
         */
        fixTreeBinding() {
            console.log("🔧 === FIXING TREE BINDING ===");
            
            const oTreeTable = this.byId("materialVariantsTree");
            
            // Try a more explicit tree binding approach
            oTreeTable.unbindRows();
            
            // Use setTimeout to ensure DOM is ready
            setTimeout(() => {
                // Get the model explicitly
                const oModel = this.getOwnerComponent().getModel();
                
                // Set the model explicitly on the tree table
                oTreeTable.setModel(oModel);
                
                // Bind with very explicit tree settings
                oTreeTable.bindRows({
                    path: "/MaterialVariantsTree",
                    parameters: {
                        treeAnnotationProperties: {
                            hierarchyLevelFor: "HierarchyLevel",
                            hierarchyNodeFor: "NodeId", 
                            hierarchyParentNodeFor: "ParentNodeId",
                            hierarchyDrillStateFor: "DrillState"
                        },
                        // numberOfExpandedLevels: 1, // Removed for manual expansion only
                        rootLevel: 1, // Explicitly set root level
                        countMode: "Request"
                    }
                });
                
                console.log("🔄 Applied explicit tree binding with root level 1");
                
                // Force the tree table to recognize it's a tree
                setTimeout(() => {
                    oTreeTable.invalidate();
                    console.log("✅ Tree binding fixed and table invalidated");
                    MessageToast.show("Tree structure applied!");
                }, 300);
            }, 100);
        },

        /**
         * Handle tree table selection change
         */
        onSelectionChange(oEvent) {
            const aSelectedIndices = oEvent.getSource().getSelectedIndices();
            const iSelectedCount = aSelectedIndices.length;
            
            console.log(`📊 Selected ${iSelectedCount} items`);
            
            if (iSelectedCount > 0) {
                MessageToast.show(`${iSelectedCount} items selected`);
            }
        },

        /**
         * Handle tree node toggle (expand/collapse)
         */
        onToggleOpenState(oEvent) {
            const iRowIndex = oEvent.getParameter("rowIndex");
            const bExpanded = oEvent.getParameter("expanded");
            
            console.log(`🌳 Node at row ${iRowIndex} ${bExpanded ? 'expanded' : 'collapsed'}`);
        },

        /**
         * Navigate back to previous page
         */
        onNavBack() {
            const oHistory = History.getInstance();
            const sPreviousHash = oHistory.getPreviousHash();

            if (sPreviousHash !== undefined) {
                window.history.go(-1);
            } else {
                const oRouter = this.getOwnerComponent().getRouter();
                oRouter.navTo("RouteSeasonUpload", {}, true);
            }
        },

        /**
         * Export tree data to Excel
         */
        onExportToExcel() {
            const oTreeTable = this.byId("materialVariantsTree");
            const oBinding = oTreeTable.getBinding("rows");
            
            if (!oBinding) {
                MessageToast.show("No data to export");
                return;
            }

            MessageToast.show("Export functionality will be implemented");
            // TODO: Implement Excel export functionality
        },

        /**
         * Expand all tree nodes
         */
        onExpandAll() {
            const oTreeTable = this.byId("materialVariantsTree");
            oTreeTable.expandToLevel(10); // Expand up to 10 levels
            
            MessageToast.show("All nodes expanded");
            console.log("🌳 Tree expanded to all levels");
        },

        /**
         * Collapse all tree nodes
         */
        onCollapseAll() {
            const oTreeTable = this.byId("materialVariantsTree");
            oTreeTable.collapseAll();
            
            MessageToast.show("All nodes collapsed");
            console.log("🌳 Tree collapsed");
        },

        /**
         * Get resource bundle for i18n
         */
        getResourceBundle() {
            return this.getOwnerComponent().getModel("i18n").getResourceBundle();
        }
    });
});
