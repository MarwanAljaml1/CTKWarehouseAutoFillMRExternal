var CTKWarehouseAutoFillMRExternal = (function () {
    "use strict";

    var isInternalSave = false;
    var isProcessingSave = false;

    function hasLookupValue(attribute) {
        if (!attribute) return false;
        var value = attribute.getValue();
        return value && value.length > 0;
    }

    async function fillWarehouses(formContext) {
        var fromAttr = formContext.getAttribute("ctkyelo_fromwarehouse");
        var toAttr = formContext.getAttribute("ctkyelo_towarehouse");
        var resourceAttr = formContext.getAttribute("ctkyelo_resource");

        if (!fromAttr || !toAttr || !resourceAttr) return false;

        var fromFilled = hasLookupValue(fromAttr);
        var toFilled = hasLookupValue(toAttr);

        if (fromFilled && toFilled) return false;

        var resourceValue = resourceAttr.getValue();
        if (!resourceValue || resourceValue.length === 0) return false;

        var resourceId = resourceValue[0].id.replace(/[{}]/g, "");

        var resource = await Xrm.WebApi.retrieveRecord(
            "bookableresource",
            resourceId,
            "?$select=_msdyn_warehouse_value"
        );

        if (!resource._msdyn_warehouse_value) return false;

        var warehouseId = resource._msdyn_warehouse_value;
        var warehouseName =
            resource["_msdyn_warehouse_value@OData.Community.Display.V1.FormattedValue"] || "";

        var warehouse = await Xrm.WebApi.retrieveRecord(
            "msdyn_warehouse",
            warehouseId,
            "?$select=_msdyn_mainrefillingwarehouse_value"
        );

        var hasChanges = false;

        if (!fromFilled && warehouse._msdyn_mainrefillingwarehouse_value) {
            fromAttr.setValue([
                {
                    id: warehouse._msdyn_mainrefillingwarehouse_value,
                    name: warehouse["_msdyn_mainrefillingwarehouse_value@OData.Community.Display.V1.FormattedValue"] || "",
                    entityType: "msdyn_warehouse"
                }
            ]);
            hasChanges = true;
        }

        if (!toFilled) {
            toAttr.setValue([
                {
                    id: warehouseId,
                    name: warehouseName,
                    entityType: "msdyn_warehouse"
                }
            ]);
            hasChanges = true;
        }

        return hasChanges;
    }

    function saveWithMode(formContext, saveMode) {
        if (saveMode === 1) {
            return formContext.data.save();
        }

        if (saveMode === 2) {
            return formContext.data.entity.save("saveandclose");
        }

        if (saveMode === 59) {
            return formContext.data.entity.save("saveandnew");
        }

        return formContext.data.save();
    }

    function onSave(executionContext) {
        var formContext = executionContext.getFormContext();
        var eventArgs = executionContext.getEventArgs();

        try {
            var saveMode = eventArgs.getSaveMode();

            // Run only for Save / Save and Close / Save and New
            if (saveMode !== 1 && saveMode !== 2 && saveMode !== 59) {
                return;
            }

            var fromAttr = formContext.getAttribute("ctkyelo_fromwarehouse");
            var toAttr = formContext.getAttribute("ctkyelo_towarehouse");
            var resourceAttr = formContext.getAttribute("ctkyelo_resource");

            if (!fromAttr || !toAttr || !resourceAttr) return;

            if (isInternalSave) {
                isInternalSave = false;
                return;
            }

            if (isProcessingSave) {
                eventArgs.preventDefault();
                return;
            }

            var fromFilled = hasLookupValue(fromAttr);
            var toFilled = hasLookupValue(toAttr);
            var resourceFilled = hasLookupValue(resourceAttr);

            if ((fromFilled && toFilled) || !resourceFilled) {
                return;
            }

            eventArgs.preventDefault();
            isProcessingSave = true;

            fillWarehouses(formContext)
                .then(function () {
                    isInternalSave = true;
                    return saveWithMode(formContext, saveMode);
                })
                .catch(function (error) {
                    console.error("OnSave warehouse fill error:", error.message || error);
                    Xrm.Navigation.openAlertDialog({
                        text: "Could not fill warehouses automatically before saving."
                    });
                })
                .finally(function () {
                    isProcessingSave = false;
                });

        } catch (error) {
            console.error("OnSave outer error:", error.message || error);
        }
    }

    return {
        onSave: onSave
    };
})();